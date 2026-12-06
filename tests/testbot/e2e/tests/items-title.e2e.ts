// Items page: each list entry carries the item's full name as its hover tooltip (title).
// Drafted from Skyramp walks of /items and the add-item form, then fitted to this package.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, uniqueName } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("an existing item shows its full name as tooltip on load and on hover", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("Hover title");
  const created = await createItem(request, name);
  expect(created.name).toBe(name);

  const items = new ItemsPage(page);
  await items.open();
  const entry = items.item(name);
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveText(name);
  await expect(entry).toHaveAttribute("title", name);
  expect(await entry.getAttribute("title")).toBe(name);

  await entry.hover();
  await expect(entry).toHaveAttribute("title", name);
});

test("an item added through the form carries its full name as tooltip, before and after reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName("Hover form");
  const items = new ItemsPage(page);
  await items.open();

  await items.newItemInput.fill(name);
  const posted = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
  );
  await items.addItemButton.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);

  const entry = items.item(name);
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute("title", name);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.itemError).toBeHidden();

  await page.reload();
  await expect(items.item(name)).toHaveCount(1);
  await expect(items.item(name)).toHaveAttribute("title", name);
});

test("a 300-character name is given in full in the tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const suffix = uniqueName("").trim();
  const name = "L".repeat(300 - suffix.length) + suffix;
  expect(name).toHaveLength(300);
  await createItem(request, name);

  const items = new ItemsPage(page);
  await items.open();
  const entry = items.item(name);
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute("title", name);
  expect((await entry.getAttribute("title"))?.length).toBe(300);
});

test("a name with markup and quote characters is shown literally in the tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `<b>Tom & "Jerry's"</b> ${uniqueName("literal")}`;
  await createItem(request, name);

  const items = new ItemsPage(page);
  await items.open();
  const entry = items.item(name);
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute("title", name);
  expect(await entry.evaluate((el) => el.textContent)).toBe(name);
  expect(await entry.evaluate((el) => el.childElementCount)).toBe(0);
  // No element is created inside the list other than its item entries (so no <b>).
  expect(await items.list.evaluate((el) => el.querySelectorAll("*").length)).toBe(await items.items.count());
});

test("every item's tooltip is its own name and the list follows GET /api/items in id order", async ({
  page,
  request,
}) => {
  page = newSkyrampPlaywrightPage(page);
  const nameA = uniqueName("Hover A");
  const nameB = uniqueName("Hover B");
  const a = await createItem(request, nameA);
  const b = await createItem(request, nameB);
  expect(b.id).toBeGreaterThan(a.id);

  const items = new ItemsPage(page);
  const apiItems = await items.open();
  await expect(items.items).toHaveCount(apiItems.length);

  const rows = await items.textsAndTitles();
  expect(rows.map(([text]) => text)).toEqual(apiItems.map((i) => i.name));
  for (const [text, title] of rows) expect(title).toBe(text);

  const texts = rows.map(([text]) => text);
  expect(texts.indexOf(nameA)).toBeGreaterThanOrEqual(0);
  expect(texts.indexOf(nameB)).toBeGreaterThan(texts.indexOf(nameA));
  await expect(items.item(nameA)).toHaveAttribute("title", nameA);
  await expect(items.item(nameB)).toHaveAttribute("title", nameB);
});
