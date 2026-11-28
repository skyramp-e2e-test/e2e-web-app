// Journey: open the Items page with no items, see the empty-state message, add the first item.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appBaseUrl, uniqueName, type Item } from "../support/items-page";

test("open Items with no items, see No items yet, add the first item", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = uniqueName("Journey item");

  await test.step("1. go to the Items page from the home page nav", async () => {
    await items.answerFirstListWithNoItems();
    await page.goto(`${appBaseUrl}/`);
    await page.getByTestId("nav-items").click();
    await expect(page).toHaveURL(/\/items$/);
  });

  await test.step("2. the Items page shows its heading, form and the empty-state message", async () => {
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(items.newItemInput).toBeVisible();
    await expect.soft(items.addItemButton).toBeVisible();
    await expect.soft(items.emptyMessage).toBeVisible();
    await expect.soft(items.emptyMessage).toHaveText("No items yet");
    await expect.soft(items.items).toHaveCount(0);
  });

  let journeyId = 0;
  await test.step("3. add the first item through the form", async () => {
    const res = await items.add(name);
    journeyId = (await res.json()).id;
    checkRequestPayload(res.request().postDataJSON(), { name });
    expect.soft(res.status()).toBe(201);
    await expect.soft(items.item(name)).toHaveCount(1);
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.emptyMessage).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. after a reload the real list is shown with the journey item last", async () => {
    const loaded = await items.open();
    const served: Item[] = await loaded.json();
    const names = served.map((i) => i.name);
    expect.soft(names.filter((n) => n === name)).toHaveLength(1);
    await expect.soft(items.items).toHaveText(names);
    await expect.soft(items.item(name)).toHaveCount(1);
    await expect.soft(items.emptyMessage).toBeHidden();
    await expect.soft(items.heading).toHaveText("Items");
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.addItemButton).toBeVisible();
    await expect.soft(items.error).toBeHidden();
    // Listed in id order, the journey item last of those that existed when it was added (another test running
    // alongside may add items after it, which follow it).
    const ids = served.map((i) => i.id);
    expect.soft(ids).toEqual([...ids].sort((a, b) => a - b));
    const at = names.indexOf(name);
    expect.soft(served.slice(0, at).every((i) => i.id < journeyId)).toBe(true);
  });
});
