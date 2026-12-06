// Items page: each item's full name is shown as its hover title (public/items.html sets li.title = item.name).
// Drafted from Skyramp walks of each case, then strengthened.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { APIRequestContext, Page } from "@playwright/test";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");
const pageTimeout = 15000;

// Every name these tests make carries this marker, so .skyramp/cleanup/delete-hover-items.sh can find them.
const unique = () => `tbhover-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

type Item = { id: number; name: string };

function credentials() {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: the test signs in through /login");
  }
  return { username, password };
}

async function seedItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

// Signs in through /login and lands on /items; returns the list the page itself loaded from GET /api/items.
async function signInToItems(page: Page): Promise<Item[]> {
  const { username, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(password);
  const itemsResponse = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  return (await (await itemsResponse).json()) as Item[];
}

async function reloadItems(page: Page): Promise<Item[]> {
  const itemsResponse = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  return (await (await itemsResponse).json()) as Item[];
}

// Every li in the list, in order, has text and title equal to the names GET /api/items returned (in id order).
async function expectListMatches(page: Page, items: Item[]) {
  const names = items.map((i) => i.name);
  expect(names.length).toBeGreaterThan(0);
  const rows = page.getByTestId("item");
  await expect(rows).toHaveCount(names.length);
  await expect(rows).toHaveText(names, { useInnerText: false });
  const titles = await rows.evaluateAll((els) => els.map((el) => el.getAttribute("title")));
  const texts = await rows.evaluateAll((els) => els.map((el) => el.textContent));
  expect(titles).toEqual(names);
  expect(titles).toEqual(texts);
}

function itemNamed(page: Page, marker: string) {
  return page.getByTestId("items-list").getByTestId("item").filter({ hasText: marker });
}

// The list's order is what this checks: the last li's text, retried until the list settles.
async function expectLastItemText(page: Page, name: string, soft = false) {
  const lastText = () =>
    page.getByTestId("items-list").getByTestId("item").evaluateAll((els) => els[els.length - 1]?.textContent ?? null);
  await (soft ? expect.soft : expect).poll(lastText).toBe(name);
}

// No element is created from the item's markup: the list's HTML holds the name only as escaped text.
async function expectNoBoldInList(page: Page, soft = false) {
  const html = () => page.getByTestId("items-list").innerHTML();
  await (soft ? expect.soft : expect).poll(html).not.toMatch(/<b[\s>]/i);
}

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("every stored item is listed with a hover title equal to its full name", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Hover seed ${unique()}`;
  const seeded = await seedItem(request, name);

  const items = await signInToItems(page);
  expect(items.find((i) => i.id === seeded.id)?.name).toBe(name);
  await expectListMatches(page, items);

  const row = itemNamed(page, name);
  await row.hover();
  await expect(row).toHaveText(name);
  await expect(row).toHaveAttribute("title", name);
});

test("a 300-character item name is given in full in the hover title", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const marker = unique();
  const name = `Long hover name ${marker} `.padEnd(300, "x");
  expect(name).toHaveLength(300);
  await seedItem(request, name);

  await signInToItems(page);
  const row = itemNamed(page, marker);
  await row.hover();
  await expect(row).toHaveAttribute("title", name);
  expect(await row.getAttribute("title")).toHaveLength(300);
  expect(await row.textContent()).toBe(name);
});

test("an item added through the form gets its hover title at once, as stored, and keeps it after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Desk lamp ${unique()}`;
  const typed = `  ${name}  `;

  await signInToItems(page);
  const input = page.getByLabel("New item");
  await input.fill(typed);
  const post = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  const reload = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.getByRole("button", { name: "Add item" }).click();
  const postResponse = await post;
  checkRequestPayload(postResponse.request().postDataJSON(), { name: typed });
  expect(postResponse.status()).toBe(201);
  expect(((await postResponse.json()) as Item).name).toBe(name);
  const listed = (await (await reload).json()) as Item[];
  expect(listed[listed.length - 1].name).toBe(name);

  await expectLastItemText(page, name);
  const last = itemNamed(page, name);
  await expect(last).toHaveText(name, { useInnerText: false });
  await last.hover();
  await expect(last).toHaveAttribute("title", name);
  await expect(input).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();

  const afterReload = await reloadItems(page);
  expect(afterReload[afterReload.length - 1].name).toBe(name);
  const row = itemNamed(page, name);
  await expect(row).toHaveText(name, { useInnerText: false });
  await expect(row).toHaveAttribute("title", name);
});

test("a name with markup and quotes appears literally in the hover title", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const marker = unique();
  const name = `<b>Tom & "Jerry"</b> ${marker}`;
  await seedItem(request, name);

  await signInToItems(page);
  const row = itemNamed(page, marker);
  await row.hover();
  await expect(row).toHaveAttribute("title", name);
  await expect(row).toHaveText(name, { useInnerText: false });
  await expectNoBoldInList(page);
});

test("sign in, add an item and hover items to read their full names", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const marker = unique();
  const longName = `Long hover name ${marker} `.padEnd(300, "x");
  const markupName = `<b>Tom & "Jerry"</b> ${marker}`;
  const newName = `Desk lamp ${marker}`;
  await seedItem(request, longName);
  await seedItem(request, markupName);
  const { username } = credentials();

  let items: Item[] = [];
  await test.step("1. sign in at /login and land on /items", async () => {
    items = await signInToItems(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. hover items already in the list, the long one and the markup one included", async () => {
    await expectListMatches(page, items);
    const longRow = page.getByTestId("item").filter({ hasText: `Long hover name ${marker}` });
    await longRow.hover();
    await expect.soft(longRow).toHaveAttribute("title", longName);
    const markupRow = page.getByTestId("item").filter({ hasText: markupName });
    await markupRow.hover();
    await expect.soft(markupRow).toHaveAttribute("title", markupName);
    await expectNoBoldInList(page, true);
  });

  await test.step("3. add '  Desk lamp …  ' through the New item form", async () => {
    await page.getByLabel("New item").fill(`  ${newName}  `);
    const post = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Add item" }).click();
    checkRequestPayload((await post).request().postDataJSON(), { name: `  ${newName}  ` });
    await expectLastItemText(page, newName, true);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. hover the new item", async () => {
    const last = itemNamed(page, newName);
    await last.hover();
    await expect.soft(last).toHaveAttribute("title", newName);
  });

  await test.step("5. reload /items and hover the new item again", async () => {
    const reloaded = await reloadItems(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    expect.soft(reloaded[reloaded.length - 1].name).toBe(newName);
    await expectLastItemText(page, newName, true);
    const last = itemNamed(page, newName);
    await last.hover();
    await expect.soft(last).toHaveText(newName, { useInnerText: false });
    await expect.soft(last).toHaveAttribute("title", newName);
    await expectListMatches(page, reloaded);
    await expect.soft(page.getByTestId("item").filter({ hasText: `Long hover name ${marker}` })).toHaveAttribute("title", longName);
    await expect.soft(page.getByTestId("item").filter({ hasText: markupName })).toHaveAttribute("title", markupName);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});
