// The Items page's item count ("<n> items" / "1 item"), shown above the list.
import type { Page } from "@playwright/test";
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, countText, uiLogin, uniqueItemName, type Item } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

function fakeItems(n: number): Item[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    name: `Item ${i + 1}`,
    created_at: "2026-01-01T00:00:00Z",
  }));
}

/** Answers the page's GET /api/items with the given status and body; other requests go to the app. */
async function stubItemsGet(page: Page, status: number, body: unknown): Promise<void> {
  await page.route("**/api/items", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) })
      : route.fallback(),
  );
}

test.describe("item count with a stubbed item list", () => {
  test("shows 0 items when there are none", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await stubItemsGet(page, 200, []);
    await items.open();
    await expect(items.count()).toHaveText("0 items");
    await expect(items.items()).toHaveCount(0);
  });

  test("uses the singular for exactly one item", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await stubItemsGet(page, 200, [{ id: 1, name: "Solo", created_at: "2026-01-01T00:00:00Z" }]);
    await items.open();
    await expect(items.count()).toHaveText("1 item");
    await expect(items.items()).toHaveText(["Solo"]);
  });

  test("shows 2 items for two items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const two = fakeItems(2);
    await stubItemsGet(page, 200, two);
    await items.open();
    await expect(items.count()).toHaveText("2 items");
    await items.expectListed(two);
  });

  test("shows 25 items for twenty-five items", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const many = fakeItems(25);
    await stubItemsGet(page, 200, many);
    await items.open();
    await expect(items.count()).toHaveText("25 items");
    await expect(items.items()).toHaveCount(25);
    await items.expectListed(many);
  });

  test("does not show undefined as the count when loading items fails", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await stubItemsGet(page, 500, { error: "Internal server error" });
    await items.open();
    // Run the page's own item load once more and wait for it to finish, so the count line has been written.
    await page.evaluate(async () => {
      const load = (window as unknown as { loadItems?: () => Promise<void> }).loadItems;
      if (typeof load === "function") await load().catch(() => undefined);
    });
    await expect(items.count()).not.toContainText("undefined");
  });
});

test.describe("item count on the running app", () => {
  test("matches the items the server returns and the items listed", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const served = await items.open();
    await expect(items.count()).toHaveText(countText(served.length));
    await expect(items.items()).toHaveCount(served.length);
    // The list is still rendered, in the order the API returns (by id).
    await items.expectListed(served);
  });

  test("goes up by one after adding an item, without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const before = await items.open();
    await expect(items.count()).toHaveText(countText(before.length));
    await page.evaluate(() => ((window as unknown as { notReloaded?: boolean }).notReloaded = true));
    const urlBefore = page.url();

    const name = uniqueItemName();
    const reloaded = items.nextItemsLoad();
    const { status, sent } = await items.submit(name);
    checkRequestPayload(sent, { name });
    expect(status).toBe(201);
    const after = await reloaded;

    // Only this test's item is new to this page; other tests may add theirs to the shared list at the same time.
    expect(after.filter((i) => i.name === name)).toHaveLength(1);
    expect(after.length).toBeGreaterThanOrEqual(before.length + 1);
    await expect(items.count()).toHaveText(countText(after.length));
    await expect(items.items()).toHaveCount(after.length);
    await expect(items.item(name)).toHaveCount(1);
    await items.expectListed(after);
    await expect(items.nameInput()).toHaveValue("");
    await expect(items.error()).toBeHidden();
    expect(page.url()).toBe(urlBefore);
    expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
  });

  test("stays the same when an add is rejected", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const before = await items.open();
    const shown = countText(before.length);
    await expect(items.count()).toHaveText(shown);

    const { status, sent } = await items.submit("   ");
    checkRequestPayload(sent, { name: "   " });
    expect(status).toBe(400);
    await expect(items.error()).toBeVisible();
    await expect(items.error()).toHaveText("name is required");
    await expect(items.count()).toHaveText(shown);
    await expect(items.items()).toHaveCount(before.length);
  });

  test("still shows the new count after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const before = await items.open();
    const name = uniqueItemName();
    const reloadedAfterAdd = items.nextItemsLoad();
    const { status } = await items.submit(name);
    expect(status).toBe(201);
    await reloadedAfterAdd;

    const afterReload = await items.reload();
    expect(afterReload.filter((i) => i.name === name)).toHaveLength(1);
    expect(afterReload.length).toBeGreaterThanOrEqual(before.length + 1);
    await expect(items.count()).toHaveText(countText(afterReload.length));
    await expect(items.items()).toHaveCount(afterReload.length);
    await expect(items.item(name)).toHaveCount(1);
  });

  test("shows whether the user is signed in", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await items.open();
    await expect(items.userStatus()).toHaveText("You are not signed in.");

    const login = new LoginPage(page);
    const { email, password } = uiLogin();
    await login.goto();
    await login.signInAs(email, password);
    await expect(items.userStatus()).toHaveText(`Signed in as ${email}`);
  });
});
