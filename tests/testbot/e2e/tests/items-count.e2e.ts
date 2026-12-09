import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, appUrl, countText, uniqueItemName, type Item } from "../pages/items-page";

// Items created here are named tb-item-count-*; the app has no delete API, so
// .skyramp/cleanup/delete-item-count-items.sh removes them through the database.

test.describe("Items page item count", () => {
  test("with no items the count reads 0 items and the list is empty", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.stubItems(200, []);
    await items.open();
    await expect(items.count).toHaveText("0 items");
    await expect(items.items).toHaveCount(0);
  });

  test("with one item the count uses the singular", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.stubItems(200, [{ id: 1, name: "Only one", created_at: "2026-01-01T00:00:00Z" }]);
    await items.open();
    await expect(items.count).toHaveText("1 item");
    await expect(items.items).toHaveText(["Only one"]);
  });

  test("with two items the count reads 2 items and lists them in order", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.stubItems(200, [
      { id: 1, name: "Alpha", created_at: "2026-01-01T00:00:00Z" },
      { id: 2, name: "Beta", created_at: "2026-01-02T00:00:00Z" },
    ]);
    await items.open();
    await expect(items.count).toHaveText("2 items");
    await expect(items.items).toHaveText(["Alpha", "Beta"]);
  });

  test("against the real app the count and list match GET /api/items", async ({ page, request }) => {
    const name = uniqueItemName("real-list");
    const created = await request.post(`${appUrl()}/api/items`, { data: { name } });
    expect(created.status()).toBe(201);

    const items = new ItemsPage(page);
    const loaded = await items.open();
    expect(loaded.map((i) => i.name)).toContain(name);
    await expect(items.count).toHaveText(countText(loaded.length));
    await expect(items.items).toHaveText(loaded.map((i) => i.name));
  });

  test("adding an item through the form updates the count without a reload", async ({ page }) => {
    const items = new ItemsPage(page);
    const before = await items.open();
    await expect(items.count).toHaveText(countText(before.length));
    await expect(items.items).toHaveCount(before.length);

    const name = uniqueItemName("form-add");
    const reload = items.nextItemsLoad();
    const post = await items.add(name);
    checkRequestPayload(post.request().postDataJSON(), { name });
    expect(post.status()).toBe(201);
    const after = (await (await reload).json()) as Item[];

    expect(after.length).toBeGreaterThanOrEqual(before.length + 1);
    await expect(items.count).toHaveText(countText(after.length));
    await expect(items.items).toHaveText(after.map((i) => i.name));
    expect(after.map((i) => i.name).at(-1)).toBe(name);
    await expect(items.error).toBeHidden();
    await expect(items.nameInput).toHaveValue("");

    const reloaded = await items.open();
    expect(reloaded.map((i) => i.name)).toContain(name);
    await expect(items.count).toHaveText(countText(reloaded.length));
    await expect(items.items.filter({ hasText: name })).toHaveCount(1);
  });

  test("a refused add leaves the count as it was", async ({ page }) => {
    const items = new ItemsPage(page);
    const before = await items.open();
    await expect(items.count).toHaveText(countText(before.length));
    await expect(items.items).toHaveCount(before.length);

    const post = await items.add("   ");
    checkRequestPayload(post.request().postDataJSON(), { name: "   " });
    expect(post.status()).toBe(400);
    await expect(items.error).toBeVisible();
    await expect(items.error).toHaveText("name is required");
    await expect(items.count).toHaveText(countText(before.length));
    await expect(items.items).toHaveCount(before.length);
  });

  test("when GET /api/items fails the count does not read undefined items", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.stubItems(500, { error: "Internal server error" });
    await items.open();
    await expect(items.userStatus).not.toHaveText("");
    await expect(items.count).not.toContainText("undefined");
  });
});
