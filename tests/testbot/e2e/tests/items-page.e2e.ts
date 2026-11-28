// Items page: empty-state message (EWA-8 AC1, AC2; Confluence page 1736705 AC1), form controls and heading
// (pasted text AC1, AC2), and adding an item (requirements.csv AC1).
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, uniqueName, type Item } from "../support/items-page";

test.describe("Items page", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  // EWA-8 AC1, Confluence page 1736705 AC1
  test("shows No items yet and lists nothing when the list is empty", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await items.answerFirstListWithNoItems();
    await items.open();

    await expect(items.emptyMessage).toBeVisible();
    await expect(items.emptyMessage).toHaveText("No items yet");
    await expect(items.items).toHaveCount(0);
    await expect(items.error).toBeHidden();
  });

  // EWA-8 AC1
  test("keeps No items yet shown after an add the server refuses", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await items.answerFirstListWithNoItems();
    await items.open();
    await expect(items.emptyMessage).toBeVisible();

    const res = await items.add("   ");
    checkRequestPayload(res.request().postDataJSON(), { name: "   " });
    expect(res.status()).toBe(400);

    await expect(items.error).toBeVisible();
    await expect(items.error).toHaveText("name is required");
    await expect(items.emptyMessage).toBeVisible();
    await expect(items.emptyMessage).toHaveText("No items yet");
    await expect(items.items).toHaveCount(0);
  });

  // EWA-8 AC2
  test("hides No items yet when the page loads with items", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("R2a item");
    await createItem(request, name);
    const items = new ItemsPage(page);
    const loaded = await items.open();
    const served: Item[] = await loaded.json();

    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveText(name);
    await expect(items.emptyMessage).toBeHidden();
    await expect(items.items).toHaveCount(served.length);
  });

  // EWA-8 AC2
  test("hides No items yet right after the first item is added, without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await items.answerFirstListWithNoItems();
    await items.open();
    await expect(items.emptyMessage).toBeVisible();
    await expect(items.emptyMessage).toHaveText("No items yet");

    const name = uniqueName("R2b item");
    const res = await items.add(name);
    checkRequestPayload(res.request().postDataJSON(), { name });
    expect(res.status()).toBe(201);

    await expect(items.emptyMessage).toBeHidden();
    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveText(name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });

  // Confluence page 1736705 AC1
  test("lists every item returned by the items API by name, in its order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const first = uniqueName("Listed item A");
    const second = uniqueName("Listed item B");
    await createItem(request, first);
    await createItem(request, second);
    expect((await listItems(request)).map((i) => i.name)).toEqual(expect.arrayContaining([first, second]));

    const items = new ItemsPage(page);
    // Compare with the list the page itself loaded: other tests may add items to the shared list meanwhile.
    const loaded = await items.open();
    const served: Item[] = await loaded.json();
    const names = served.map((i) => i.name);
    expect(names).toEqual(expect.arrayContaining([first, second]));

    await expect(items.items).toHaveText(names);
    await expect(items.item(first)).toHaveCount(1);
    await expect(items.item(second)).toHaveCount(1);
    await expect(items.emptyMessage).toBeHidden();
  });

  // pasted text AC1
  test("shows the name input and the submit button of the add form", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await items.open();

    await expect(items.newItemInput).toBeVisible();
    await expect(items.newItemInput).toBeEditable();
    await expect(items.addItemButton).toBeVisible();
    await expect(items.addItemButton).toBeEnabled();
    await expect(items.addItemButton).toHaveText("Add item");
  });

  // pasted text AC2
  test("shows the page title as its level-one heading", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await items.open();

    await expect(items.heading).toHaveText("Items");
  });

  // requirements.csv AC1
  test("adding an item lists its name, and it stays listed after a reload", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    await items.open();

    const name = uniqueName("CSV item");
    const res = await items.add(name);
    checkRequestPayload(res.request().postDataJSON(), { name });
    expect(res.status()).toBe(201);

    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveText(name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();

    await page.reload();
    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveText(name);
    expect((await listItems(request)).filter((i) => i.name === name)).toHaveLength(1);
  });
});
