// Journey: open Items with no items, add the first one, and the empty-state message goes away
// (EWA-8 AC1-AC2, Confluence page 1736705 AC1, requirements.csv AC1, Pasted text AC1-AC2).
// Runs against the real app with no stubs; it needs an app whose database holds no items yet.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, uniqueName } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("a new user opens Items with no items, adds the first item and the empty message goes away", async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = uniqueName("First item");

  await test.step("1. open the home page and click Items in the navigation", async () => {
    await page.goto(`${baseUrl}/`);
    const listed = items.waitForList();
    await page.getByTestId("nav-items").click();
    await listed;
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. the Items page before any item exists", async () => {
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(items.nameInput).toBeVisible();
    await expect.soft(items.addButton).toBeVisible();
    await expect.soft(items.emptyMessage).toBeVisible();
    await expect.soft(items.emptyMessage).toHaveText("No items yet");
    await expect.soft(items.rows).toHaveCount(0);
  });

  await test.step("3. type a name in New item and click Add item", async () => {
    await items.nameInput.fill(name);
    const added = items.waitForAdd();
    const relisted = items.waitForList();
    await items.addButton.click();
    checkRequestPayload((await added).request().postDataJSON(), { name });
    await relisted;
    await expect.soft(items.row(name)).toHaveCount(1);
    await expect.soft(items.rows).toHaveText([name]);
    await expect.soft(items.emptyMessage).toBeHidden();
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. reload the page", async () => {
    const relisted = items.waitForList();
    await page.reload();
    await relisted;
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(items.rows).toHaveText([name]);
    await expect.soft(items.emptyMessage).toBeHidden();
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
