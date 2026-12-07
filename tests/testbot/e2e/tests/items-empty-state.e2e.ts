// Journey: open the Items page with no items, add the first item and see it listed.
import { test, expect, ItemsPage, uniqueName, pagesUrl, EMPTY_MESSAGE } from "../support/items-page";

test("from no items, adding the first item lists it and hides No items yet", async ({ page }) => {
  const name = uniqueName("First item");
  const items = new ItemsPage(page);

  await test.step("1. open Items from the navigation", async () => {
    // The database may already hold items: the page's first GET /api/items is answered with [].
    await items.stubEmptyList();
    await page.goto(`${pagesUrl}/`);
    const listed = page.waitForResponse((r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items");
    await page.getByTestId("nav-items").click();
    await listed;
    await expect.soft(page).toHaveURL(/\/items$/);
  });

  await test.step("2. the page with no items", async () => {
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(items.nameInput).toBeVisible();
    await expect.soft(items.nameInput).toBeEditable();
    await expect.soft(items.addButton).toBeVisible();
    await expect.soft(items.addButton).toBeEnabled();
    await expect.soft(items.emptyMessage).toBeVisible();
    await expect.soft(items.emptyMessage).toHaveText(EMPTY_MESSAGE);
    await expect.soft(items.rows).toHaveCount(0);
    await expect.soft(items.error).toBeHidden();
    await items.unstubList();
  });

  await test.step("3. add the first item with Add item", async () => {
    const { status, listed } = await items.add(name);
    expect.soft(status).toBe(201);
    expect.soft(listed?.[listed.length - 1]).toBe(name);
    await expect.soft(items.row(name)).toHaveText([name]);
    await expect.soft(items.emptyMessage).toBeHidden();
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.nameInput).toHaveValue("");
  });

  await test.step("4. reload the page", async () => {
    const listed = await items.reload();
    expect.soft(listed).toContain(name);
    // The rows equal, in id order, the names GET /api/items returned.
    await expect.soft(items.rows).toHaveText(listed);
    await expect.soft(items.row(name)).toHaveText([name]);
    await expect.soft(items.emptyMessage).toBeHidden();
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.addButton).toBeVisible();
    await expect.soft(items.error).toBeHidden();
  });
});
