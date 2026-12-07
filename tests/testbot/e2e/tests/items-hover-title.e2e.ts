// The items page shows each item's full name as its hover tooltip (title), and the list itself is unchanged.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, nameOfLength, uniqueSuffix } from "../support/items";

test.use({ viewport: { width: 1280, height: 900 } });

test("items listed on page load carry their full stored name as tooltip", async ({ page, request }) => {
  const u = uniqueSuffix();
  const shortName = `Seeded ${u}`;
  const longName = nameOfLength(`Seeded long ${u}`, 300);
  await createItem(request, shortName);
  await createItem(request, longName);
  const stored = await listItems(request);
  const storedShort = stored.find((i) => i.name === shortName);
  const storedLong = stored.find((i) => i.name === longName);
  expect(storedShort?.name).toBe(shortName);
  expect(storedLong?.name.length).toBe(300);

  const items = new ItemsPage(page);
  const loaded = await items.open();

  for (const name of [shortName, longName]) {
    const row = items.row(name);
    await expect(row).toHaveAttribute("data-testid", "item");
    await expect(row).toHaveAttribute("title", name);
    expect(await row.textContent()).toBe(name);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
  }
  expect((await items.row(longName).getAttribute("title"))?.length).toBe(300);

  // Every row the page rendered on load: tooltip equals the name GET /api/items gave it, which is also its text.
  await expect(items.rows).toHaveCount(loaded.length);
  expect(await items.rowTitles()).toEqual(loaded.map((i) => i.name));
  expect(await items.rowTexts()).toEqual(loaded.map((i) => i.name));
});

test("an added item gets its trimmed name as tooltip without a reload", async ({ page }) => {
  const u = uniqueSuffix();
  const typed = `  Hover check ${u}  `;
  const expected = `Hover check ${u}`;
  const items = new ItemsPage(page);
  await items.open();
  await items.page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true));

  const res = await items.add(typed);
  checkRequestPayload(res.request().postDataJSON(), { name: typed });
  expect(res.status()).toBe(201);
  expect((await res.json()).name).toBe(expected);

  const last = items.rows.last();
  await expect(last).toHaveText(expected);
  await expect(last).toHaveAttribute("title", expected);
  expect(await last.textContent()).toBe(expected);
  await last.hover();
  await expect(last).toHaveAttribute("title", expected);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.error).toBeHidden();
  expect(await items.page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
});

test("a 300-character name is the whole tooltip, not cut short", async ({ page }) => {
  const u = uniqueSuffix();
  const longName = nameOfLength(`Long ${u}`, 300);
  const items = new ItemsPage(page);
  await items.open();

  const res = await items.add(longName);
  checkRequestPayload(res.request().postDataJSON(), { name: longName });

  const row = items.row(longName);
  await expect(row).toHaveAttribute("data-testid", "item");
  await expect(row).toHaveAttribute("title", longName);
  await row.hover();
  const title = await row.getAttribute("title");
  expect(title?.length).toBe(300);
  expect(title).toBe(longName);
});

test("a name with markup and special characters is shown literally in tooltip and text", async ({ page }) => {
  const u = uniqueSuffix();
  const name = `<b>Bold</b> & "quotes" ünïcødé ${u}`;
  const items = new ItemsPage(page);
  await items.open();

  const res = await items.add(name);
  checkRequestPayload(res.request().postDataJSON(), { name });

  const row = items.row(name);
  await expect(row).toHaveAttribute("data-testid", "item");
  await expect(row).toHaveAttribute("title", name);
  await row.hover();
  await expect(row).toHaveAttribute("title", name);
  expect(await row.textContent()).toBe(name);
  await expect(row.locator("b")).toHaveCount(0);
  await expect(items.list.locator("b")).toHaveCount(0);
});

test("rows still show each name as text, one per item, in GET /api/items order", async ({ page, request }) => {
  const u = uniqueSuffix();
  const first = `Order first ${u}`;
  const second = `Order second ${u}`;
  const items = new ItemsPage(page);
  await items.open();
  await items.add(first);
  await expect(items.row(first)).toHaveAttribute("data-testid", "item");
  await items.add(second);
  await expect(items.row(second)).toHaveAttribute("data-testid", "item");

  // Fresh load: compare against the very list the page fetched, so items others add cannot race the comparison.
  const loaded = await items.open();
  const ids = loaded.map((i) => i.id);
  expect(ids).toEqual([...ids].sort((a, b) => a - b));
  await expect(items.rows).toHaveCount(loaded.length);
  expect(await items.rowTexts()).toEqual(loaded.map((i) => i.name));

  const texts = await items.rowTexts();
  expect(texts.filter((t) => t === first || t === second)).toEqual([first, second]);
  const stored = (await listItems(request)).filter((i) => i.name === first || i.name === second);
  expect(stored.map((i) => i.name)).toEqual([first, second]);
});
