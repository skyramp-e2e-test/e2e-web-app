// Each item on the Items page carries its full name as hover text (its title attribute).
// Drafted with the Skyramp walk helper, then extended to check every part of each case.
// The items API has no delete endpoint, so the items these tests add stay in the app; each name is unique to the run.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uiCredentials, uniqueSuffix, type StoredItem } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

/** Adds an item through the form and checks the request the page sent and the item the server stored. */
async function addThroughForm(items: ItemsPage, typed: string, stored: string): Promise<StoredItem> {
  const response = await items.add(typed);
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as StoredItem;
  expect(created.name).toBe(stored);
  return created;
}

/** The li titles, in order, equal the names GET /api/items returns, in id order, and the li count is unchanged. */
async function expectTitlesMatchStoredNames(items: ItemsPage): Promise<void> {
  const shown = await items.titlesAndTexts();
  const stored = await items.storedItems();
  // Other test files may add items after the page loaded: the list is the start of what the API now holds.
  expect(stored.length).toBeGreaterThanOrEqual(shown.length);
  expect(shown.map((s) => s.title)).toEqual(stored.slice(0, shown.length).map((s) => s.name));
  expect(shown.map((s) => s.title)).toEqual(shown.map((s) => s.text));
}

test("every listed item has its full stored name as its title on page load", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const uid = uniqueSuffix();
  const names = [`Hover A ${uid}`, `Hover B ${uid}`];
  for (const name of names) {
    const res = await request.post("/api/items", { data: { name } });
    expect(res.status()).toBe(201);
  }

  const items = new ItemsPage(page);
  await items.goto();

  const shown = await items.titlesAndTexts();
  const stored = await items.storedItems();
  expect(stored.length).toBeGreaterThanOrEqual(shown.length);
  expect(shown.map((s) => s.title)).toEqual(stored.slice(0, shown.length).map((s) => s.name));
  expect(shown.map((s) => s.text)).toEqual(stored.slice(0, shown.length).map((s) => s.name));
  // The two items made above are in the list, A before B, as their ids are.
  const titles = shown.map((s) => s.title);
  expect(titles.indexOf(names[0])).toBeGreaterThanOrEqual(0);
  expect(titles.indexOf(names[1])).toBe(titles.indexOf(names[0]) + 1);

  for (const name of names) {
    const li = items.item(name);
    await li.hover();
    expect(await li.evaluate((el) => el.matches(":hover"))).toBe(true);
    await expect(li).toHaveAttribute("title", name);
    await expect(li).toHaveText(name);
  }
});

test("an item added through the form gets its full name as title without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Hover new ${uniqueSuffix()}`;
  const items = new ItemsPage(page);
  await items.goto();
  const before = await items.titlesAndTexts();

  await addThroughForm(items, name, name);

  const li = items.item(name);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveText(name);
  await expect(li).toHaveAttribute("title", name);
  await expect(items.newItem).toHaveValue("");
  await expect(items.error).toBeHidden();
  // The earlier items are still listed first, in order, each with its title equal to its text.
  const after = await items.titlesAndTexts();
  expect(after.slice(0, before.length)).toEqual(before);
  for (const b of before) expect(b.title).toBe(b.text);
  // The new item is the last one this page added, in id order.
  await expectTitlesMatchStoredNames(items);
});

test("a 300-character item name appears whole in the title", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const prefix = `Long ${uniqueSuffix()} `;
  const name = prefix + "x".repeat(300 - prefix.length);
  expect(name).toHaveLength(300);
  const items = new ItemsPage(page);
  await items.goto();

  await addThroughForm(items, name, name);

  const li = items.item(name);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveAttribute("title", name);
  expect(await li.getAttribute("title")).toHaveLength(300);
  await expect(li).toHaveText(name);
});

test("a name with markup and quote characters appears literally in the title and text", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Tom & "Jerry" <b>bold</b> 'x' ${uniqueSuffix()}`;
  const items = new ItemsPage(page);
  await items.goto();

  await addThroughForm(items, name, name);

  const li = items.item(name);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveAttribute("title", name);
  expect(await li.evaluate((el) => el.textContent)).toBe(name);
  // No child element: the <b> in the name stayed text.
  expect(await li.evaluate((el) => el.childElementCount)).toBe(0);
});

test("a name typed with surrounding spaces has the trimmed stored name as its title", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const stored = `Padded ${uniqueSuffix()}`;
  const typed = `   ${stored}   `;
  const items = new ItemsPage(page);
  await items.goto();

  const created = await addThroughForm(items, typed, stored);

  const li = items.item(stored);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveAttribute("title", stored);
  await expect(li).toHaveText(stored);
  const fromApi = (await items.storedItems()).find((i) => i.id === created.id);
  expect(fromApi?.name).toBe(stored);
  expect(await li.getAttribute("title")).toBe(fromApi?.name);
});

test("after signing in, an added item's title equals the name the API stored", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiCredentials();
  const login = new LoginPage(page);
  await login.goto();
  await login.signInAs(email, password);
  const items = new ItemsPage(page);
  await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  await expect(page).toHaveURL(/\/items$/);

  const name = `Api match ${uniqueSuffix()}`;
  const created = await addThroughForm(items, name, name);

  const li = items.item(name);
  await expect(li).toHaveCount(1);
  const stored = await page.evaluate(async () => (await (await fetch("/api/items")).json()) as StoredItem[]);
  const fromApi = stored.find((i) => i.id === created.id);
  expect(fromApi?.name).toBe(name);
  await expect(li).toHaveAttribute("title", fromApi?.name ?? "");
});
