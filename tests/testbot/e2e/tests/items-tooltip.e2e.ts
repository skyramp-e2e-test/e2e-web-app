// Items page: each list entry carries its full name as its hover tooltip (title), and the list still renders
// names, test ids, order and the add-item form as before.
// Drafted from a Skyramp walk of the Items page (sign in, add an item, find it by its title), then fitted per case.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, stamp } from "../support/items";

// The list is shared with other tests running at the same time, which only ever append to it. The page renders the
// list from one GET /api/items, so what it shows is the start of what a later GET /api/items returns.
async function apiNamesShown(request: Parameters<typeof listItems>[0], count: number) {
  return (await listItems(request)).slice(0, count).map((i) => i.name);
}

test("every listed item has its full stored name as title, a 300+ character name included", async ({ page, request }) => {
  const s = stamp();
  const longName = `Probe long ${s} ` + "x".repeat(300);
  const plainName = `Plain ${s}`;
  const long = await createItem(request, longName);
  const plain = await createItem(request, plainName);
  expect(long.name).toBe(longName);
  expect(plain.name).toBe(plainName);

  const items = new ItemsPage(page);
  await items.open();
  await expect(items.entryNamed(longName)).toHaveCount(1);

  const shown = await items.rendered();
  const apiNames = await apiNamesShown(request, shown.length);
  expect(shown.map((e) => e.title)).toEqual(apiNames);

  const longEntry = items.entryNamed(longName);
  await expect(longEntry).toHaveAttribute("title", longName);
  expect(longName.length).toBeGreaterThanOrEqual(330);
  await expect(items.entryNamed(plainName)).toHaveAttribute("title", plainName);
  await longEntry.hover();
  await expect(items.entryTitled(longName)).toBeVisible();
});

test("the title holds HTML-special, quoted and non-ASCII names verbatim, and the trimmed name as saved", async ({ page, request }) => {
  const s = stamp();
  const htmlName = `Probe <b>bold</b> & "q" 'a' ${s}`;
  const unicodeName = `Probe café 日本 😀 ${s}`;
  const paddedSaved = `Probe padded ${s}`;
  await createItem(request, htmlName);
  await createItem(request, unicodeName);
  const padded = await createItem(request, `   ${paddedSaved}   `);
  expect(padded.name).toBe(paddedSaved);

  const items = new ItemsPage(page);
  await items.open();

  await expect(items.entryNamed(htmlName)).toHaveCount(1);
  expect(await items.entryNamed(htmlName).getAttribute("title")).toBe(htmlName);
  await expect(items.entryNamed(htmlName).locator("b")).toHaveCount(0);

  await expect(items.entryNamed(unicodeName)).toHaveCount(1);
  expect(await items.entryNamed(unicodeName).getAttribute("title")).toBe(unicodeName);

  await expect(items.entryNamed(paddedSaved)).toHaveCount(1);
  expect(await items.entryNamed(paddedSaved).getAttribute("title")).toBe(paddedSaved);
  await expect(items.entryNamed(paddedSaved)).toHaveText(paddedSaved, { useInnerText: false });
});

test("an item added through the form has its full-name title at once, without a reload", async ({ page }) => {
  const name = `New item with a long descriptive name for the tooltip ${stamp()} ` + "y".repeat(120);
  const items = new ItemsPage(page);
  await items.open();
  let navigated = false;
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) navigated = true;
  });

  const posted = await items.addItem(name);
  expect(posted.status()).toBe(201);
  checkRequestPayload(posted.request().postDataJSON(), { name });

  await expect(items.entries().last()).toHaveText(name);
  await expect(items.entries().last()).toHaveAttribute("title", name);
  await items.entries().last().hover();
  await expect(items.entryTitled(name)).toBeVisible();
  expect(navigated).toBe(false);
});

test("items made before the page opened and items added through the form keep their titles after a reload", async ({ page, request }) => {
  const s = stamp();
  const olderName = `Older ${s}`;
  const newerName = `Newer ${s}`;
  await createItem(request, olderName);

  const items = new ItemsPage(page);
  await items.open();
  await expect(items.entryNamed(olderName)).toHaveAttribute("title", olderName);
  const posted = await items.addItem(newerName);
  expect(posted.status()).toBe(201);
  checkRequestPayload(posted.request().postDataJSON(), { name: newerName });
  await expect(items.entryNamed(newerName)).toHaveCount(1);

  await items.open();
  await expect(items.entryNamed(olderName)).toHaveAttribute("title", olderName);
  await expect(items.entryNamed(newerName)).toHaveAttribute("title", newerName);
  const shown = await items.rendered();
  const apiNames = await apiNamesShown(request, shown.length);
  expect(shown.map((e) => e.title)).toEqual(apiNames);
});

test("each entry still shows the item's name as text with data-testid item, in GET /api/items order", async ({ page, request }) => {
  const s = stamp();
  const seeded = [`Order one ${s}`, `Order two ${s}`, `Order three ${s}`];
  const made = [];
  for (const n of seeded) made.push(await createItem(request, n));
  expect(made[0].id).toBeLessThan(made[1].id);
  expect(made[1].id).toBeLessThan(made[2].id);

  const items = new ItemsPage(page);
  await items.open();
  await expect(items.entryNamed(seeded[2])).toHaveCount(1);

  const shown = await items.rendered();
  await expect(items.itemEntries()).toHaveCount(shown.length);
  expect(shown.every((e) => e.testid === "item")).toBe(true);
  const apiNames = await apiNamesShown(request, shown.length);
  expect(shown.map((e) => e.text)).toEqual(apiNames);
  const texts = shown.map((e) => e.text);
  const positions = seeded.map((n) => texts.indexOf(n));
  expect(positions.every((p) => p >= 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
});

test("adding an item through the form appends it to the list and clears the input", async ({ page }) => {
  const name = `Appended ${stamp()}`;
  const items = new ItemsPage(page);
  await items.open();
  const before = await items.itemEntries().count();

  const posted = await items.addItem(name);
  expect(posted.status()).toBe(201);
  checkRequestPayload(posted.request().postDataJSON(), { name });

  await expect(items.itemEntries().last()).toHaveText(name);
  // Other tests may add items at the same time; this one's is the last and nothing was dropped.
  expect(await items.itemEntries().count()).toBeGreaterThanOrEqual(before + 1);
  await expect(items.entryNamed(name)).toHaveCount(1);
  await expect(items.newItemInput()).toHaveValue("");
});
