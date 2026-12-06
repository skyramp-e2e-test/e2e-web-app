// Items page: each list entry carries its item's full name as its hover title (title attribute).
// The app has no route that deletes an item, so the items these tests create stay in the app; each name is unique.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import {
  baseUrl,
  createItem,
  expectEveryTitleEqualsText,
  expectListMatchesApi,
  listItems,
  readEntries,
} from "../support/items";

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

test("every listed item carries a hover title equal to its full name for items stored before the page loads", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const s = stamp();
  const plain = await createItem(request, `Hover plain ${s}`);
  const second = await createItem(request, `Hover second ${s}`);
  expect(plain.name).toBe(`Hover plain ${s}`);
  expect(second.name).toBe(`Hover second ${s}`);
  const apiBefore = await listItems(request);

  await page.goto(`${baseUrl}/items`);
  await expect(page.getByTestId("item").filter({ hasText: second.name })).toHaveCount(1);
  await expectListMatchesApi(page, request, apiBefore);

  const entry = page.getByTestId("item").filter({ hasText: plain.name });
  await expect(entry).toHaveAttribute("title", plain.name);
  await expect(entry).toHaveText(plain.name);
  await expect(page.getByTestId("item").filter({ hasText: second.name })).toHaveAttribute("title", second.name);
  await entry.hover();
  const byTitle = page.getByTitle(plain.name, { exact: true });
  await expect(byTitle).toBeVisible();
  await expect(byTitle).toHaveCount(1);
  await expect(byTitle).toHaveAttribute("data-testid", "item");
  await expect(byTitle).toHaveText(plain.name);
  await expect(entry).toHaveAttribute("title", plain.name);
});

test("every entry's title and text match GET /api/items in order on a list that may hold earlier items", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const made = await createItem(request, `Hover any ${stamp()}`);
  const apiBefore = await listItems(request);
  expect(apiBefore.map((i) => i.name)).toContain(made.name);

  await page.goto(`${baseUrl}/items`);
  await expect(page.getByTestId("item").filter({ hasText: made.name })).toHaveCount(1);
  await expectListMatchesApi(page, request, apiBefore);
  await expectEveryTitleEqualsText(page);
});

test("a very long item name is given in full in the hover title", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const s = stamp();
  const longName = `Hover long ${s} ` + "x".repeat(500);
  const stored = await createItem(request, longName);
  expect(stored.name).toBe(longName);

  await page.goto(`${baseUrl}/items`);
  const entry = page.getByTestId("item").filter({ hasText: `Hover long ${s}` });
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute("title", longName);
  const title = await entry.getAttribute("title");
  expect(title).toBe(longName);
  expect(title?.length).toBe(longName.length);
  await expect(entry).toHaveText(longName);
});

test("names with HTML-special characters, quotes, non-ASCII text and surrounding spaces appear in the title as stored", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const s = stamp();
  const html = await createItem(request, `Hover <b>"q"</b> & 'a' ${s}`);
  const unicode = await createItem(request, `Hover 日本語 émoji 🎉 ${s}`);
  const spaced = await createItem(request, `   Hover spaced ${s}   `);
  expect(html.name).toBe(`Hover <b>"q"</b> & 'a' ${s}`);
  expect(unicode.name).toBe(`Hover 日本語 émoji 🎉 ${s}`);
  expect(spaced.name).toBe(`Hover spaced ${s}`);

  await page.goto(`${baseUrl}/items`);
  const cases = [
    { find: `'a' ${s}`, name: html.name },
    { find: `🎉 ${s}`, name: unicode.name },
    { find: `Hover spaced ${s}`, name: spaced.name },
  ];
  for (const c of cases) {
    const entry = page.getByTestId("item").filter({ hasText: c.find });
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveAttribute("title", c.name);
    expect(await entry.getAttribute("title")).toBe(c.name);
    expect(await entry.textContent()).toBe(c.name);
    expect(await entry.evaluate((el) => el.childElementCount)).toBe(0);
  }
});

test("an item added through the Add item form gets the hover title at once and keeps it after reload", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const s = stamp();
  const typed = `Hover via form ${s} ` + "y".repeat(200);
  const expectedPayload = { name: typed };

  await page.goto(`${baseUrl}/items`);
  await expect(page.getByTestId("add-item-submit")).toBeVisible();
  const apiBefore = await listItems(request);
  await page.getByTestId("item-name-input").fill(typed);
  const postPromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await page.getByTestId("add-item-submit").click();
  const post = await postPromise;
  checkRequestPayload(post.request().postDataJSON(), expectedPayload);
  expect(post.status()).toBe(201);

  const entry = page.getByTestId("item").filter({ hasText: `Hover via form ${s}` });
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute("title", typed);
  await expect(entry).toHaveText(typed);

  // The new entry comes after every item stored before it was added, at its id-order place.
  const apiAfter = await listItems(request);
  const index = apiAfter.findIndex((i) => i.name === typed);
  expect(index).toBeGreaterThanOrEqual(apiBefore.length);
  await expect.poll(async () => (await readEntries(page))[index]).toEqual({ text: typed, title: typed });
  await expectListMatchesApi(page, request, apiBefore);
  await expectEveryTitleEqualsText(page);

  await page.reload();
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute("title", typed);
  await expect(entry).toHaveText(typed);
  const entries = await readEntries(page);
  expect(entries[index]).toEqual({ text: typed, title: typed });
  await expectEveryTitleEqualsText(page);
});
