// Items page: empty-state message, item list and add form.
// Drafted from Skyramp walks of /items (add item, refused add), then fitted to the ItemsPage page object.
import { test, expect, ItemsPage, uniqueName, appUrl, EMPTY_MESSAGE } from "../support/items-page";

test.describe("Items page empty state (EWA-8)", () => {
  test("shows No items yet and no rows when the list is empty (EWA-8 AC1, Confluence page 1736705 AC1)", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.stubEmptyList();
    expect(await items.open()).toEqual([]);
    await expect(items.emptyMessage).toBeVisible();
    await expect(items.emptyMessage).toHaveText(EMPTY_MESSAGE);
    await expect(items.rows).toHaveCount(0);
  });

  test("a refused whitespace-only add keeps No items yet and an empty list (EWA-8 AC1)", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.stubEmptyList();
    await items.open();
    await expect(items.emptyMessage).toHaveText(EMPTY_MESSAGE);
    const { status } = await items.add("   ");
    expect(status).toBe(400);
    await expect(items.error).toBeVisible();
    await expect(items.error).toHaveText("name is required");
    await expect(items.emptyMessage).toBeVisible();
    await expect(items.emptyMessage).toHaveText(EMPTY_MESSAGE);
    await expect(items.rows).toHaveCount(0);
  });

  test("hides the message when the page loads with items (EWA-8 AC2)", async ({ page, request }) => {
    const name = uniqueName("R2a");
    const created = await request.post(`${appUrl}/api/items`, { data: { name } });
    expect(created.status()).toBe(201);
    const items = new ItemsPage(page);
    const listed = await items.open();
    expect(listed).toContain(name);
    await expect(items.row(name)).toHaveText([name]);
    await expect(items.rows).toHaveText(listed);
    await expect(items.emptyMessage).toBeHidden();
  });

  test("adding the first item hides the message without a reload (EWA-8 AC2)", async ({ page }) => {
    const name = uniqueName("First");
    const items = new ItemsPage(page);
    await items.stubEmptyList();
    await items.open();
    await expect(items.emptyMessage).toBeVisible();
    await expect(items.emptyMessage).toHaveText(EMPTY_MESSAGE);
    await expect(items.rows).toHaveCount(0);
    await items.unstubList();

    const { status, listed } = await items.add(name);
    expect(status).toBe(201);
    await expect(items.emptyMessage).toBeHidden();
    await expect(items.row(name)).toHaveText([name]);
    expect(listed).toBeDefined();
    await expect(items.rows).toHaveText(listed ?? []);
  });

  test("the message stays hidden after a reload once an item exists (EWA-8 AC2)", async ({ page }) => {
    const name = uniqueName("Reload");
    const items = new ItemsPage(page);
    await items.stubEmptyList();
    await items.open();
    await expect(items.emptyMessage).toHaveText(EMPTY_MESSAGE);
    expect((await items.add(name)).status).toBe(201);
    await items.unstubList();

    const listed = await items.reload();
    expect(listed).toContain(name);
    await expect(items.emptyMessage).toBeHidden();
    await expect(items.row(name)).toHaveText([name]);
  });
});

test.describe("Items page list (Confluence page 1736705)", () => {
  test("shows every item GET /api/items returns by name, in order (Confluence page 1736705 AC1)", async ({ page, request }) => {
    const alpha = uniqueName("Alpha");
    const beta = uniqueName("Beta");
    expect((await request.post(`${appUrl}/api/items`, { data: { name: alpha } })).status()).toBe(201);
    expect((await request.post(`${appUrl}/api/items`, { data: { name: beta } })).status()).toBe(201);

    const items = new ItemsPage(page);
    const listed = await items.open();
    expect(listed.indexOf(alpha)).toBeGreaterThanOrEqual(0);
    expect(listed.indexOf(beta)).toBe(listed.indexOf(alpha) + 1);
    // The page's rows equal, one for one and in order, the names its own GET /api/items returned.
    await expect(items.rows).toHaveText(listed);
    await expect(items.emptyMessage).toBeHidden();
  });
});

test.describe("Adding an item (requirements.csv)", () => {
  test("an item added with Add item is listed at once and after a reload (requirements.csv AC1)", async ({ page }) => {
    const name = uniqueName("CSV");
    const items = new ItemsPage(page);
    await items.open();
    const { status, listed } = await items.add(name);
    expect(status).toBe(201);
    expect(listed?.[listed.length - 1]).toBe(name);
    await expect(items.row(name)).toHaveText([name]);
    await expect(items.nameInput).toHaveValue("");

    const reloaded = await items.reload();
    expect(reloaded).toContain(name);
    await expect(items.row(name)).toHaveText([name]);
  });
});

test.describe("Items page form and heading (pasted requirement text)", () => {
  test("has a text field labelled New item (Pasted text AC1)", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.open();
    await expect(items.nameInput).toBeVisible();
    await expect(items.nameInput).toBeEditable();
  });

  test("has an Add item button (Pasted text AC1)", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.open();
    await expect(items.addButton).toBeVisible();
    await expect(items.addButton).toBeEnabled();
    await expect(items.addButton).toHaveText("Add item");
  });

  test("the heading reads Items (Pasted text AC2)", async ({ page }) => {
    const items = new ItemsPage(page);
    await items.open();
    await expect(items.heading).toBeVisible();
    await expect(items.heading).toHaveText("Items");
  });
});
