// Items page (/items): every list item carries its full name as its hover title, and the list still renders as before.
// The app has no endpoint that deletes items, so the items these tests add stay; each is named uniquely ("Hover ...").
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import {
  addItemThroughForm,
  apiItemNames,
  baseUrl,
  itemNamed,
  listedItems,
  signIn,
  uniqueName,
} from "../support/items-page";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("an item added through the form has its full name as its hover title", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const name = uniqueName("Hover added");
  const item = await addItemThroughForm(page, name);
  await item.hover();
  await expect(item).toHaveAttribute("title", name);
  await expect(item).toHaveText(name);
  await expect(page.getByTitle(name, { exact: true })).toBeVisible();
  await expect(page.getByLabel("New item")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
});

test("a 300-character name is given in full in the title", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const prefix = uniqueName("Long-");
  const name = prefix + "x".repeat(300 - prefix.length);
  expect(name).toHaveLength(300);
  const item = await addItemThroughForm(page, name);
  await expect(item).toHaveAttribute("title", name);
  expect(await item.getAttribute("title")).toHaveLength(300);
});

test("items saved before the page loads have their full name as title", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const name = uniqueName("Hover preexisting");
  const created = await page.request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(created.status()).toBe(201);
  expect((await created.json()).name).toBe(name);

  await page.goto(`${baseUrl}/items`);
  const item = itemNamed(page, name);
  await expect(item).toHaveText(name);
  await expect(item).toHaveAttribute("title", name);
  const items = await listedItems(page);
  expect(items.length).toBeGreaterThan(0);
  for (const { text, title } of items) {
    expect(title, `title of the item "${text}"`).toBe(text);
  }
});

test("a name with HTML-like and quote characters is shown literally in the title", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const name = uniqueName(`<b>Tom & "Jerry"</b> 'x'`);
  const item = await addItemThroughForm(page, name);
  await expect(item).toHaveAttribute("title", name);
  await expect(item).toHaveText(name);
  await expect(item.locator("*")).toHaveCount(0);
});

test("a name entered with surrounding spaces gets the trimmed name as title", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const trimmed = uniqueName("Padded");
  const item = await addItemThroughForm(page, `   ${trimmed}   `, trimmed);
  await expect(item).toHaveAttribute("title", trimmed);
  expect(await item.textContent()).toBe(trimmed);
});

test("the full-name title is still there after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const name = uniqueName("Hover reload");
  await addItemThroughForm(page, name);
  await page.reload();
  const item = itemNamed(page, name);
  await expect(item).toHaveText(name);
  await expect(item).toHaveAttribute("title", name);
});

test("the list shows each name as its text, in the order GET /api/items returns", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const name = uniqueName("Hover order");
  const created = await page.request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(created.status()).toBe(201);
  // Other tests may add items meanwhile: reload until the page and the API agree on one snapshot.
  await expect(async () => {
    await page.reload();
    await expect(itemNamed(page, name)).toHaveText(name);
    const shown = (await listedItems(page)).map((i) => i.text);
    const fromApi = await apiItemNames(page);
    expect(shown).toEqual(fromApi);
  }).toPass({ timeout: 20000 });
});
