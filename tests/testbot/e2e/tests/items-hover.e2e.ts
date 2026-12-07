// Items page (/items): each item shows its full name on hover (its title), and the list itself is unchanged.
// Drafted with the Skyramp walk helper, then extended with hover and exact-value checks.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, uniqueSuffix } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test("every listed item carries its full stored name as its hover title", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const suffix = uniqueSuffix();
  const seeded = [`Seed A ${suffix}`, `Seed B ${suffix}`];
  for (const name of seeded) await createItem(request, name);

  const items = new ItemsPage(page);
  await items.goto();

  for (const name of seeded) {
    const li = items.itemWithText(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveJSProperty("textContent", name);
    expect(await items.hoverTitle(li)).toBe(name);
  }

  // Every entry: one per item of GET /api/items, in id order; its text and title both equal that item's name.
  await expect(async () => {
    await items.page.reload();
    const names = (await listItems(request)).map((i) => i.name);
    await expect(items.items).toHaveCount(names.length, { timeout: 2000 });
    const entries = await items.entries();
    expect(entries.map((e) => e.title)).toEqual(names);
    expect(entries.map((e) => e.text)).toEqual(names);
  }).toPass({ timeout: 20000 });
});

test("a 300-character name is shown in full on hover, not cut short", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const suffix = uniqueSuffix();
  const name = `Long ${suffix}-`.padEnd(296, "x") + "-END";
  expect(name.length).toBe(300);
  await createItem(request, name);

  const items = new ItemsPage(page);
  await items.goto();
  const li = items.itemWithText(suffix);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveJSProperty("textContent", name);
  const title = await items.hoverTitle(li);
  expect(title).toBe(name);
  expect(title?.length).toBe(300);
  expect(title?.endsWith("-END")).toBe(true);
});

test("a name with markup, quotes, ampersand, accents and repeated spaces is shown on hover exactly as stored", async ({
  page,
  request,
}) => {
  page = newSkyrampPlaywrightPage(page);
  const suffix = uniqueSuffix();
  const name = `<b>Bold</b> "q" & éè ☃  two  spaces ${suffix}`;
  const created = await createItem(request, name);
  expect(created.name).toBe(name);

  const items = new ItemsPage(page);
  await items.goto();
  const stored = await listItems(request);
  const index = stored.findIndex((i) => i.id === created.id);
  expect(index).toBeGreaterThanOrEqual(0);
  expect(stored[index].name).toBe(name);

  // The entry at that item's place in the list (the order is what places it) carries its name as title.
  await expect.poll(async () => (await items.entries())[index]?.title).toBe(name);

  const li = items.itemWithText(suffix);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveAttribute("title", name);
  await expect(li).toHaveJSProperty("textContent", name);
  // No markup is interpreted: the entry has no child elements, so no <b> inside it.
  await expect(li.locator("*")).toHaveCount(0);
  expect(await items.hoverTitle(li)).toBe(name);
});

test("an item added through the form shows its full name on hover right away, without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Hover add ${uniqueSuffix()}`;
  const items = new ItemsPage(page);
  await items.goto();

  await items.newItemInput.fill(`  ${name}  `);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await items.addItemButton.click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
  expect(response.status()).toBe(201);

  const li = items.itemWithText(name);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveJSProperty("textContent", name);
  await expect(li).toHaveAttribute("title", name);
  expect(await items.hoverTitle(li)).toBe(name);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.itemError).toBeHidden();
});

test("an item saved earlier still shows its full name on hover after the page is reloaded", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Hover reload ${uniqueSuffix()}`;
  const items = new ItemsPage(page);
  await items.goto();

  await items.newItemInput.fill(`  ${name}  `);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await items.addItemButton.click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
  await expect(items.itemWithText(name)).toHaveCount(1);

  await page.reload();
  const li = items.itemWithText(name);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveJSProperty("textContent", name);
  await expect(li).toHaveAttribute("title", name);
  expect(await items.hoverTitle(li)).toBe(name);
});
