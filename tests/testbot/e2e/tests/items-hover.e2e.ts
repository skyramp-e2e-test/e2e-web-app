// Items page: every listed item carries its full name as hover text (title).
// Other tests may add items to the same app at the same time; items are only ever appended (ORDER BY id),
// so each test checks the items listed up to the ones it made, found by their index in GET /api/items.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import {
  ItemsPage,
  LoginPage,
  createItem,
  listItems,
  skyrampPage,
  uiCredentials,
  type ItemRow,
} from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

async function signIn(page: import("@playwright/test").Page): Promise<ItemsPage> {
  const { username, password } = uiCredentials();
  const login = new LoginPage(page);
  await login.goto();
  await login.signInAs(username, password);
  await expect(page).toHaveURL(/\/items$/);
  const items = new ItemsPage(page);
  await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  return items;
}

function indexOf(rows: ItemRow[], created: ItemRow): number {
  const i = rows.findIndex((r) => r.id === created.id);
  expect(i, `item ${created.id} is in GET /api/items`).toBeGreaterThanOrEqual(0);
  return i;
}

test("every listed item shows its full stored name as hover title on page load", async ({ page, request }) => {
  page = skyrampPage(page);
  const ts = Date.now();
  const a = await createItem(request, `Hover item A ${ts}`);
  const b = await createItem(request, `Hover item B ${ts}`);
  expect(a.name).toBe(`Hover item A ${ts}`);
  expect(b.name).toBe(`Hover item B ${ts}`);

  const itemsPage = await test.step("sign in and open /items", () => signIn(page));
  const rows = await listItems(request);
  indexOf(rows, a);
  indexOf(rows, b);

  await test.step("every item up to the created ones has title and text equal to its stored name", async () => {
    await itemsPage.waitForAtLeast(rows.length);
    const pairs = (await itemsPage.textAndTitles()).slice(0, rows.length);
    expect(pairs).toEqual(rows.map((r) => [r.name, r.name]));
  });

  await test.step("hovering each created item leaves its title on it", async () => {
    for (const name of [a.name, b.name]) {
      const li = itemsPage.item(name);
      await li.hover();
      await expect(li).toHaveAttribute("title", name);
      await expect(li).toHaveText(name);
    }
  });
});

test("an item added through the form gets its trimmed name as title, before and after reload", async ({ page, request }) => {
  page = skyrampPage(page);
  const name = `Hover added ${Date.now()}`;
  const itemsPage = await test.step("sign in and open /items", () => signIn(page));
  const before = await listItems(request);
  await itemsPage.waitForAtLeast(before.length);
  const beforePairs = (await itemsPage.textAndTitles()).slice(0, before.length);

  const posted = await test.step("add the item with padded spaces", () => itemsPage.add(`  ${name}  `));
  checkRequestPayload(posted.request().postDataJSON(), { name: `  ${name}  ` });
  expect(posted.status()).toBe(201);
  const created = (await posted.json()) as ItemRow;
  expect(created.name).toBe(name);

  await test.step("the new item shows its trimmed name as text and title without a reload", async () => {
    indexOf(await listItems(request), created);
    const li = itemsPage.item(name);
    await expect(li).toHaveText(name);
    await expect(li).toHaveAttribute("title", name);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    await expect(itemsPage.newItem).toHaveValue("");
    await expect(itemsPage.error).toBeHidden();
  });

  await test.step("after reloading, the item and every earlier item keep their own name as title", async () => {
    await itemsPage.goto();
    const rows = await listItems(request);
    const i = indexOf(rows, created);
    await itemsPage.waitForAtLeast(i + 1);
    const after = (await itemsPage.textAndTitles()).slice(0, i + 1);
    expect(after.slice(0, before.length)).toEqual(beforePairs);
    expect(after.slice(0, before.length)).toEqual(before.map((r) => [r.name, r.name]));
    await expect(itemsPage.item(name)).toHaveAttribute("title", name);
    await expect(itemsPage.item(name)).toHaveText(name);
  });
});

test("a 1000-character item name is given in full as hover title", async ({ page, request }) => {
  page = skyrampPage(page);
  const suffix = ` long ${Date.now()}`;
  const name = "L".repeat(1000) + suffix;
  const created = await createItem(request, name);
  expect(created.name).toBe(name);

  const itemsPage = await signIn(page);
  indexOf(await listItems(request), created);
  const li = itemsPage.item(name);
  await expect(li).toHaveText(name);
  await expect(li).toHaveAttribute("title", name);
  const title = await li.getAttribute("title");
  expect(title?.length).toBe(1000 + suffix.length);
  expect(title).toBe(name);
});

test("a name with markup, quotes, ampersands, non-ASCII or a line break is shown literally as title", async ({ page, request }) => {
  page = skyrampPage(page);
  const ts = Date.now();
  const names = [`<b>bold</b> & "quoted" 'apos' — ünïcødé 🚀 ${ts}`, `line1\nline2 ${ts}`];
  const created = [];
  for (const name of names) {
    const row = await createItem(request, name);
    expect(row.name).toBe(name);
    created.push(row);
  }

  const itemsPage = await signIn(page);
  const rows = await listItems(request);
  for (const row of created) {
    await test.step(`title is literal for ${JSON.stringify(row.name)}`, async () => {
      indexOf(rows, row);
      const li = itemsPage.item(row.name);
      await expect(li).toHaveAttribute("title", row.name);
      expect(await li.getAttribute("title")).toBe(row.name);
      expect(await li.evaluate((el) => el.textContent)).toBe(row.name);
      await expect(li.locator("*")).toHaveCount(0);
    });
  }
});
