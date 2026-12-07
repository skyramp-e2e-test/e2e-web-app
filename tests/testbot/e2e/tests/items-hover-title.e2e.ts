// Hover titles on the Items page: every listed item carries its full name in its title attribute.
// Started from Skyramp walk recordings of the Items page and its Add item form, then strengthened.
import { test, expect, type APIRequestContext, type Page, type Locator } from "@playwright/test";
import { checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

// These tests read and compare the whole Items list, so they run one after another.
test.describe.configure({ mode: "serial" });

type Item = { id: number; name: string; created_at: string };

const LONG_PHRASE = "Quarterly inventory reconciliation for the north warehouse loading dock";
const LONG_NAME = [LONG_PHRASE, LONG_PHRASE, LONG_PHRASE, LONG_PHRASE].join(" ");

function uniq(): string {
  return `tbhover-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name.trim());
  return item;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

// Opens /items and waits until the list shows what the page's own GET /api/items returned.
async function openItemsPage(page: Page): Promise<Item[]> {
  const loaded = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
  );
  await page.goto(`${baseUrl}/items`);
  const items = (await (await loaded).json()) as Item[];
  await expect(page.getByTestId("item")).toHaveCount(items.length);
  return items;
}

// The list items whose visible text is exactly `name`.
function itemsNamed(page: Page, name: string): Locator {
  return page.getByTestId("item").filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
}

// Every li, in order, has text and title equal to the API's name for it.
async function expectListMatches(page: Page, items: Item[]): Promise<void> {
  const lis = page.getByTestId("item");
  await expect(lis).toHaveCount(items.length);
  const names = items.map((i) => i.name);
  await expect.soft.poll(() => listTitles(page)).toEqual(names);
  await expect.soft(lis).toHaveText(names);
}

// The title attribute of every listed item, in list order.
function listTitles(page: Page): Promise<(string | null)[]> {
  return page.getByTestId("item").evaluateAll((els) => els.map((el) => el.getAttribute("title")));
}

// The visible text of every listed item, in list order.
function listTexts(page: Page): Promise<string[]> {
  return page.getByTestId("item").allTextContents();
}

function uiCredentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test("every listed item has its full name as its hover title", async ({ page: rawPage, request }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  const tag = uniq();
  const alpha = await createItem(request, `Hover check alpha ${tag}`);
  const beta = await createItem(request, `Hover check beta ${tag}`);

  await openItemsPage(page);
  const items = await listItems(request);
  expect(items.map((i) => i.id)).toEqual(expect.arrayContaining([alpha.id, beta.id]));

  await expectListMatches(page, items);

  for (const made of [alpha, beta]) {
    const li = itemsNamed(page, made.name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect(li).toHaveAttribute("title", made.name);
    expect(await li.getAttribute("title")).toBe(made.name);
  }
});

test("an item added through the form shows its trimmed full name on hover without a reload", async ({
  page: rawPage,
  request,
}) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  const tag = uniq();
  // Make sure there is at least one earlier item whose title must survive the add.
  await createItem(request, `Hover check earlier ${tag}`);
  const before = await openItemsPage(page);
  expect(before.length).toBeGreaterThan(0);

  const typed = `  Spaced name ${tag}  `;
  const stored = `Spaced name ${tag}`;
  await page.getByLabel("New item").fill(typed);
  const posted = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  const reloaded = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const postResponse = await posted;
  checkRequestPayload(postResponse.request().postDataJSON(), { name: typed });
  expect(postResponse.status()).toBe(201);
  const created = (await postResponse.json()) as Item;
  expect(created.name).toBe(stored);
  const after = (await (await reloaded).json()) as Item[];

  await expect(page.getByTestId("item")).toHaveCount(after.length);
  // The new item is the last in the list: its text and title are the stored (trimmed) name.
  await expect.soft.poll(async () => (await listTexts(page)).at(-1)).toBe(stored);
  await expect.soft.poll(async () => (await listTitles(page)).at(-1)).toBe(stored);
  const added = itemsNamed(page, stored);
  await expect(added).toHaveCount(1);
  await expect.soft(added).toHaveAttribute("title", stored);
  await added.hover();
  expect.soft(await added.getAttribute("title")).toBe(stored);
  await expect.soft(page.getByLabel("New item")).toHaveValue("");
  await expect.soft(page.getByTestId("item-error")).toBeHidden();

  // The items listed before the add keep their own titles, in their places.
  const beforeNames = before.map((i) => i.name);
  await expect.soft.poll(async () => (await listTitles(page)).slice(0, before.length)).toEqual(beforeNames);
  expect.soft(after.slice(0, before.length).map((i) => i.id)).toEqual(before.map((i) => i.id));
});

test("a 287-character item name appears in its hover title in full", async ({ page: rawPage, request }) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  expect(LONG_NAME.length).toBe(287);
  await createItem(request, LONG_NAME);

  const items = await openItemsPage(page);
  const expectedCount = items.filter((i) => i.name === LONG_NAME).length;
  expect(expectedCount).toBeGreaterThan(0);
  const matches = itemsNamed(page, LONG_NAME);
  await expect(matches).toHaveCount(expectedCount);
  for (const li of await matches.all()) {
    await li.hover();
    await expect(li).toHaveAttribute("title", LONG_NAME);
    const title = await li.getAttribute("title");
    expect(title).toBe(LONG_NAME);
    expect(title?.length).toBe(287);
    expect(title).not.toContain("…");
  }
});

test("a name with HTML-like and special characters appears in its hover title literally", async ({
  page: rawPage,
  request,
}) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  const name = `<b>Tom & "Jerry"</b> café ✓ ${uniq()}`;
  await createItem(request, name);

  await openItemsPage(page);
  const li = itemsNamed(page, name);
  await expect(li).toHaveCount(1);
  await li.hover();
  await expect(li).toHaveAttribute("title", name);
  expect(await li.getAttribute("title")).toBe(name);
  // The name is text, not markup: the item holds no <b> element.
  expect(await li.evaluate((el) => el.querySelector("b") === null)).toBe(true);
});

test("a signed-in user adds a long-named item and reads its full name on hover, also after a reload", async ({
  page: rawPage,
  request,
}) => {
  const page = newSkyrampPlaywrightPage(rawPage);
  const { username, password } = uiCredentials();
  const tag = uniq();
  const stored = `${LONG_NAME} ${tag}`;
  const typed = `  ${stored}  `;

  await test.step("1. sign in on /login", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. add an item with a long name through New item", async () => {
    await page.getByLabel("New item").fill(typed);
    const posted = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const postResponse = await posted;
    checkRequestPayload(postResponse.request().postDataJSON(), { name: typed });
    expect.soft(postResponse.status()).toBe(201);
    await expect.soft(itemsNamed(page, stored)).toHaveCount(1);
    await expect.soft.poll(async () => (await listTexts(page)).at(-1)).toBe(stored);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("3. hover the new item and read its title", async () => {
    const added = itemsNamed(page, stored);
    await added.hover();
    await expect.soft(added).toHaveAttribute("title", stored);
    expect.soft(await added.getAttribute("title")).toBe(stored);
  });

  await test.step("4. reload the Items page and hover the item again", async () => {
    await openItemsPage(page);
    const items = await listItems(request);
    expect.soft(items[items.length - 1].name).toBe(stored);
    await expectListMatches(page, items);
    await expect.soft.poll(async () => (await listTitles(page)).at(-1)).toBe(stored);
    const added = itemsNamed(page, stored);
    await added.hover();
    await expect.soft(added).toHaveText(stored);
    await expect.soft(added).toHaveAttribute("title", stored);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
  });
});
