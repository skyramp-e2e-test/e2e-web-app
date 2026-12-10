// The /items list shows each item's full name as its hover tooltip (title attribute).
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, uniqueToken } from "../support/items";

test.use({ viewport: { width: 1280, height: 900 } });

test("every item shows its full name as the hover tooltip on page load", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const a = await createItem(request, uniqueToken("Hover A"));
  const b = await createItem(request, uniqueToken("Hover B"));
  const apiNames = new Map((await listItems(request)).map((i) => [i.id, i.name]));
  expect(apiNames.get(a.id)).toBe(a.name);
  expect(apiNames.get(b.id)).toBe(b.name);

  const items = new ItemsPage(page);
  await items.goto();
  for (const created of [a, b]) {
    const li = items.item(created.name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect(li).toHaveAttribute("title", apiNames.get(created.id)!);
    await expect(li).toHaveText(apiNames.get(created.id)!);
  }
});

test("a 500-character item name is shown in full in the tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const token = uniqueToken("Long");
  const name = token + " " + "x".repeat(500 - token.length - 1);
  expect(name).toHaveLength(500);
  await createItem(request, name);

  const items = new ItemsPage(page);
  await items.goto();
  const li = items.items.filter({ hasText: token });
  await expect(li).toHaveCount(1);
  await li.hover();
  await expect(li).toHaveAttribute("title", name);
  expect(await li.getAttribute("title")).toHaveLength(500);
  await expect(li).toHaveText(name);
});

test("a name with markup, quotes and non-ASCII characters is shown literally in the tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `<b>Bold</b> "quoted" & 'single' café ✓ ${uniqueToken("mark")}`;
  await createItem(request, name);

  const items = new ItemsPage(page);
  await items.goto();
  const li = items.item(name);
  await expect(li).toHaveCount(1);
  await li.hover();
  await expect(li).toHaveAttribute("title", name);
  await expect(li).toHaveText(name);
  // A <b> child would be its own element whose whole text is "Bold"; the literal name keeps it inside the li's text.
  await expect(li.getByText("Bold", { exact: true })).toHaveCount(0);
});

test("an item added with the Add item form gets its tooltip without a reload", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueToken("Hover new");
  const items = new ItemsPage(page);
  await items.goto();
  // Marks this document: it is still there after the add only if the page did not reload.
  await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

  await items.newItemInput.fill(`  ${name}  `);
  const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await items.addButton.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
  expect(response.status()).toBe(201);

  const li = items.item(name);
  await expect(li).toHaveCount(1);
  await li.hover();
  await expect(li).toHaveAttribute("title", name);
  await expect(li).toHaveText(name);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.error).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  const stored = (await listItems(request)).filter((i) => i.name === name);
  expect(stored).toHaveLength(1);
});

test("every entry's tooltip and text equal the API's names in id order", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const a = await createItem(request, uniqueToken("Order A"));
  const b = await createItem(request, uniqueToken("Order B"));

  const items = new ItemsPage(page);
  await items.goto();
  await expect(items.item(b.name)).toHaveCount(1);
  const entries = await items.entries();
  // Other tests may add items after the page loaded: items are listed by id, so the page shows a prefix of the API list.
  const api = await listItems(request);
  const apiNames = api.slice(0, entries.length).map((i) => i.name);
  expect(entries.map((e) => e.text)).toEqual(apiNames);
  expect(entries.map((e) => e.title)).toEqual(apiNames);
  const texts = entries.map((e) => e.text);
  expect(texts.indexOf(a.name)).toBeGreaterThanOrEqual(0);
  expect(texts.indexOf(a.name)).toBeLessThan(texts.indexOf(b.name));
});
