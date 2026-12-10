// Items page: each item's full name is shown on hover (its list entry's title attribute).
// Drafted with the Skyramp walk helper, then strengthened by hand.
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: these tests need it to reach the app`);
  return value;
}

const appUrl = requireEnv("SKYRAMP_TEST_BASE_URL").replace(/\/$/, "");
const pagesUrl = requireEnv("SKYRAMP_TEST_SERVICE_URL_UI").replace(/\/$/, "");

// Every name these tests create carries this marker, so leftovers can be found (the app has no delete endpoint).
const runId = `tbhover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

type Item = { id: number; name: string; created_at: string };

// The tests share the items list and count its entries, so they run one after another.
test.describe.configure({ mode: "serial" });

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as Item;
  expect(body.name).toBe(name);
  return body;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function itemEntries(page: Page): Locator {
  return page.getByTestId("items-list").getByTestId("item");
}

function entryNamed(page: Page, name: string): Locator {
  return itemEntries(page).filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
}

// Opens the Items page and returns the item list the page itself fetched to render.
async function openItems(page: Page): Promise<Item[]> {
  const listResponse = page.waitForResponse(
    (r) => r.url() === `${appUrl}/api/items` && r.request().method() === "GET",
  );
  await page.goto(`${pagesUrl}/items`);
  const items = (await (await listResponse).json()) as Item[];
  await expect(itemEntries(page)).toHaveCount(items.length);
  return items;
}

// Text and title attribute of every entry, in list order.
function entryTextAndTitle(entries: Locator): Promise<[string | null, string | null][]> {
  return entries.evaluateAll((els) => els.map((el) => [el.textContent, el.getAttribute("title")] as [string | null, string | null]));
}

test("every listed item has its stored name as its hover title", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const alpha = `Hover alpha ${runId}`;
  const beta = `Hover beta ${runId}`;
  await createItem(request, alpha);
  await createItem(request, beta);

  const items = await openItems(page);
  expect(items.map((i) => i.name)).toEqual(expect.arrayContaining([alpha, beta]));
  expect(await entryTextAndTitle(itemEntries(page))).toEqual(items.map((i) => [i.name, i.name]));

  for (const name of [alpha, beta]) {
    const entry = entryNamed(page, name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
  }
});

test("an item added through the form has its full name as hover title without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const typed = `  Form added ${runId} ${"x".repeat(300)} `;
  const stored = typed.trim();

  const before = await openItems(page);
  const navigations: string[] = [];
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) navigations.push(f.url());
  });

  await page.getByLabel("New item").fill(typed);
  const addRequest = page.waitForRequest(
    (r) => r.url() === `${appUrl}/api/items` && r.method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  checkRequestPayload((await addRequest).postDataJSON(), { name: typed });

  const entries = itemEntries(page);
  await expect(entries).toHaveCount(before.length + 1);
  const added = entryNamed(page, stored);
  await expect(added).toHaveCount(1);
  await added.hover();
  await expect(added).toHaveAttribute("title", stored);
  await expect.poll(() => added.textContent()).toBe(stored);
  const all = await entryTextAndTitle(entries);
  for (const [text, title] of all) expect(title).toBe(text);
  expect(all).toEqual([...before.map((i) => [i.name, i.name]), [stored, stored]]);
  await expect(page.getByLabel("New item")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
  expect(navigations).toEqual([]);
});

test("long names and names with markup characters are shown in full and literally", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const longName = `Hover check long ${runId} ${"lorem ipsum ".repeat(40)}`.trim();
  const markupName = `<b>Tom & "Jerry"</b> 'q' ${runId}`;
  await createItem(request, longName);
  await createItem(request, markupName);

  await openItems(page);
  for (const name of [longName, markupName]) {
    const entry = entryNamed(page, name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    expect((await entry.getAttribute("title"))?.length).toBe(name.length);
    expect(await entry.textContent()).toBe(name);
    await expect(entry.locator("*")).toHaveCount(0);
  }
});

test("journey: sign in, add a long-named item and hover it to see its full name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const username = requireEnv("SKYRAMP_UI_USERNAME");
  const password = requireEnv("SKYRAMP_UI_PASSWORD");
  const name = `Journey hover ${runId} ${"very long item name ".repeat(12)}`.trim();
  const entries = itemEntries(page);
  let earlier: Item[] = [];

  await test.step("1. sign in and land on the Items page", async () => {
    await page.goto(`${pagesUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    const listResponse = page.waitForResponse(
      (r) => r.url() === `${appUrl}/api/items` && r.request().method() === "GET",
    );
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${pagesUrl}/items`);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    earlier = (await (await listResponse).json()) as Item[];
  });

  await test.step("2. every listed entry's hover title is its own text", async () => {
    await expect(entries).toHaveCount(earlier.length);
    expect.soft(await entryTextAndTitle(entries)).toEqual(earlier.map((i) => [i.name, i.name]));
  });

  await test.step("3. add an item with a long name", async () => {
    await page.getByLabel("New item").fill(name);
    const addRequest = page.waitForRequest(
      (r) => r.url() === `${appUrl}/api/items` && r.method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    checkRequestPayload((await addRequest).postDataJSON(), { name });
    await expect(entries).toHaveCount(earlier.length + 1);
    await expect.soft(entryNamed(page, name)).toHaveCount(1);
    await expect.soft.poll(() => entryNamed(page, name).textContent()).toBe(name);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. hover the new item", async () => {
    await entryNamed(page, name).hover();
    await expect.soft(entryNamed(page, name)).toHaveAttribute("title", name);
  });

  await test.step("5. reload and hover the new item again", async () => {
    await openItems(page);
    await expect.soft(entries).toHaveCount(earlier.length + 1);
    await entryNamed(page, name).hover();
    const all = await entryTextAndTitle(entries);
    expect.soft(all).toEqual([...earlier.map((i) => [i.name, i.name]), [name, name]]);
    await expect.soft(entryNamed(page, name)).toHaveAttribute("title", name);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});
