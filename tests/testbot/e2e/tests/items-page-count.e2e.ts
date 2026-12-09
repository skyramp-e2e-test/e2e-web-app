// The item count on the Items page, and the list it sits above.
// Drafted from Skyramp walks of /items (add item, refused add), then fitted to the ItemsPage page object.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl, formatCount, uniqueName, type Item } from "../items-page";

test.describe("Items page count", () => {
  let items: ItemsPage;

  test.beforeEach(async ({ page }) => {
    items = new ItemsPage(newSkyrampPlaywrightPage(page));
  });

  test("shows the total count in the plural form with several items", async ({ request }) => {
    for (const name of [uniqueName("count-a"), uniqueName("count-b")]) {
      const res = await request.post(`${appUrl()}/api/items`, { data: { name } });
      expect(res.status()).toBe(201);
    }
    const loaded = await items.open();
    const n = loaded.length;
    expect(n).toBeGreaterThanOrEqual(2);
    await expect(items.items).toHaveCount(n);
    await expect(items.count).toHaveText(`${n} items`);
  });

  test("uses the singular form for exactly one item", async () => {
    await items.page.route("**/api/items", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 200, json: [{ id: 1, name: "Only item", created_at: "2026-01-01T00:00:00Z" }] })
        : route.continue(),
    );
    await items.open();
    await expect(items.count).toHaveText("1 item");
    await expect(items.items).toHaveText(["Only item"]);
  });

  test("shows 0 items when there are none", async () => {
    await items.page.route("**/api/items", (route) =>
      route.request().method() === "GET" ? route.fulfill({ status: 200, json: [] }) : route.continue(),
    );
    await items.open();
    await expect(items.count).toHaveText("0 items");
    await expect(items.items).toHaveCount(0);
  });

  test("count goes up by one after adding an item, and stays after a reload", async ({ request }) => {
    const name = uniqueName("count-add");
    const before = await items.open();
    const n = before.length;
    await test.step("count before adding", async () => {
      await expect(items.items).toHaveCount(n);
      await expect(items.count).toHaveText(formatCount(n));
    });

    const navigations: string[] = [];
    items.page.on("framenavigated", (f) => f === items.page.mainFrame() && navigations.push(f.url()));

    await test.step("add an item through the form", async () => {
      const { post, reloaded } = await items.add(name);
      checkRequestPayload(post.request().postDataJSON(), { name });
      expect(post.status()).toBe(201);
      const after = (await (await reloaded).json()) as Item[];
      expect.soft(after.length).toBe(n + 1);
      await expect.soft(items.items).toHaveText([...before.map((i) => i.name), name]);
      await expect.soft(items.items).toHaveCount(n + 1);
      await expect.soft(items.count).toHaveText(formatCount(n + 1));
      await expect.soft(items.nameInput).toHaveValue("");
      expect.soft(navigations, "the page did not reload").toEqual([]);
    });

    await test.step("count after reloading the page", async () => {
      const reloaded = await items.reload();
      expect.soft(reloaded.length).toBe(n + 1);
      await expect.soft(items.count).toHaveText(formatCount(n + 1));
      await expect.soft(items.items).toHaveCount(n + 1);
      await expect.soft(items.items).toHaveText([...before.map((i) => i.name), name]);
      const api = (await (await request.get(`${appUrl()}/api/items`)).json()) as Item[];
      expect.soft(api.length).toBe(n + 1);
      expect.soft(api.filter((i) => i.name === name)).toHaveLength(1);
    });
  });

  test("a refused add leaves the count unchanged", async ({ request }) => {
    const before = await items.open();
    const n = before.length;
    await expect(items.count).toHaveText(formatCount(n));

    await items.nameInput.fill("   ");
    const posted = items.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
    await items.addButton.click();
    const post = await posted;
    checkRequestPayload(post.request().postDataJSON(), { name: "   " });
    expect(post.status()).toBe(400);

    await expect(items.error).toBeVisible();
    await expect(items.error).toHaveText("name is required");
    await expect(items.count).toHaveText(formatCount(n));
    await expect(items.items).toHaveCount(n);
    const api = (await (await request.get(`${appUrl()}/api/items`)).json()) as Item[];
    expect(api.length).toBe(n);
  });

  test("lists each item's name in the order the API returns them, by id", async () => {
    const loaded = await items.open();
    const ids = loaded.map((i) => i.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    await expect(items.items).toHaveText(loaded.map((i) => i.name));
  });

  test("count does not read undefined when loading the items fails", async () => {
    await items.page.route("**/api/items", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, json: { error: "Internal server error" } })
        : route.continue(),
    );
    const failed = items.nextItemsLoad();
    await items.page.goto(`${appUrl()}/items`);
    expect((await failed).status()).toBe(500);
    // Let the page script finish handling the failed load before reading the count.
    await items.page.waitForLoadState("networkidle");
    await items.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))));
    await expect(items.count).not.toContainText("undefined");
  });
});
