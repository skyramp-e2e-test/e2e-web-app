// Each item on the Items page carries its full name as its hover tooltip (title attribute).
// Drafts recorded with the Skyramp walk helper, then strengthened.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItemViaApi, storedItems, uniqueName, baseUrl } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("items that exist when the page opens carry their full name as tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const nameA = uniqueName("Hover pre A");
  const nameB = uniqueName("Hover pre B");
  await createItemViaApi(request, nameA);
  await createItemViaApi(request, nameB);
  const stored = (await storedItems(request)).filter((i) => i.name === nameA || i.name === nameB).map((i) => i.name);
  expect(stored).toEqual([nameA, nameB]);

  const items = new ItemsPage(page);
  await items.open();
  for (const name of stored) {
    const item = items.item(name);
    await expect(item).toHaveCount(1);
    expect(await items.hoverTitle(item)).toBe(name);
    await expect(item).toHaveAttribute("title", name);
    await expect(item).toHaveText(name);
  }
  // Every rendered item's tooltip is its own name.
  const rendered = await items.textsAndTitles();
  expect(rendered.length).toBeGreaterThanOrEqual(2);
  for (const [text, title] of rendered) expect(title).toBe(text);
});

test("an item added through the form gets its full name as tooltip, before and after reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("Hover form");
  const items = new ItemsPage(page);
  await page.goto(`${baseUrl}/login`);
  await items.signIn();
  await expect(items.userStatus).toHaveText(`Signed in as ${process.env.SKYRAMP_UI_USERNAME}`);

  const response = await items.addItem(name);
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);

  const added = items.item(name);
  await expect(added).toHaveCount(1);
  await expect.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(name);
  expect(await items.hoverTitle(added)).toBe(name);
  await expect(added).toHaveAttribute("title", name);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.itemError).toBeHidden();

  await page.reload();
  await expect(added).toHaveCount(1);
  expect(await items.hoverTitle(added)).toBe(name);
  await expect(added).toHaveAttribute("title", name);
  await expect(added).toHaveText(name);
});

test("a 300-character name is carried whole in the tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `${uniqueName("Long")} `.padEnd(300, "x");
  expect(name).toHaveLength(300);
  await createItemViaApi(request, name);

  const items = new ItemsPage(page);
  await items.open();
  const item = items.item(name);
  await expect(item).toHaveCount(1);
  const title = await items.hoverTitle(item);
  expect(title).toBe(name);
  expect(title).toHaveLength(300);
  await expect(item).toHaveAttribute("title", name);
});

test("a name with markup, quotes, ampersands and non-ASCII is shown literally in the tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `<b>Tag & "quote" 'apos'</b> café ✓ ${uniqueName("mk")}`;
  await createItemViaApi(request, name);

  const items = new ItemsPage(page);
  await items.open();
  const item = items.item(name);
  await expect(item).toHaveCount(1);
  expect(await items.hoverTitle(item)).toBe(name);
  await expect(item).toHaveAttribute("title", name);
  expect(await item.textContent()).toBe(name);
  expect(await item.evaluate((el) => el.childElementCount)).toBe(0);
});

test("a name typed with surrounding spaces shows the trimmed stored name as tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const trimmed = uniqueName("Padded");
  const typed = `   ${trimmed}   `;
  const items = new ItemsPage(page);
  await items.open();

  const response = await items.addItem(typed);
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  expect(response.status()).toBe(201);

  const stored = (await storedItems(request)).filter((i) => i.name.includes(trimmed)).map((i) => i.name);
  expect(stored).toEqual([trimmed]);

  const item = items.item(trimmed);
  await expect(item).toHaveCount(1);
  expect(await items.hoverTitle(item)).toBe(trimmed);
  await expect(item).toHaveAttribute("title", trimmed);
  await expect(item).toHaveText(trimmed);
  expect(await item.textContent()).toBe(trimmed);
});
