// Items page: each item shows its full name on hover (li title = item name).
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItemNames, uniqueItemName } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test.describe("Items page full-name tooltip", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("every listed item carries its full name as its title, in API order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const first = uniqueItemName("list-first");
    const second = uniqueItemName("list-second");
    await createItem(request, first);
    await createItem(request, second);

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.item(second)).toBeVisible();

    for (const name of [first, second]) {
      await items.item(name).hover();
      await expect(items.item(name)).toHaveAttribute("title", name);
      await expect(items.item(name)).toHaveText(name);
    }

    const rendered = await items.renderedItems();
    const apiNames = await listItemNames(request);
    const renderedTexts = rendered.map((r) => r.text);
    // Same order as the API: both of ours, first before second, in the page and in GET /api/items.
    expect(renderedTexts.indexOf(first)).toBeLessThan(renderedTexts.indexOf(second));
    expect(apiNames.indexOf(first)).toBeLessThan(apiNames.indexOf(second));
    // The page shows the items the API returned, in that order (the API may since have more, added by other tests).
    expect(apiNames.slice(0, renderedTexts.length)).toEqual(renderedTexts);
    // Every rendered item's title is exactly its visible name.
    expect(rendered.map((r) => r.title)).toEqual(renderedTexts);
  });

  test("a 300-character name is carried whole in the title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const marker = uniqueItemName("long");
    const name = "L".repeat(300 - marker.length) + marker;
    expect(name).toHaveLength(300);
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    const li = items.item(name);
    await li.hover();
    await expect(li).toHaveText(name);
    await expect(li).toHaveAttribute("title", name);
    const title = await li.getAttribute("title");
    expect(title).toHaveLength(300);
    expect(title!.slice(-marker.length)).toBe(marker);
  });

  test("an item added through the form gets the full-name title without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueItemName("form");
    const items = new ItemsPage(page);
    await items.goto();

    await items.newItemInput.fill(name);
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    const reloaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await items.addItemButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    await reloaded;

    // The list re-rendered by script ends with the new item; no navigation happened.
    expect(page.url()).toMatch(/\/items$/);
    await expect(items.item(name)).toHaveText(name);
    await expect.poll(async () => (await items.renderedItems()).map((r) => r.text).pop()).toBe(name);
    await items.item(name).hover();
    await expect(items.item(name)).toHaveAttribute("title", name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
  });

  test("a name with HTML and quote characters appears in the title as literal text", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>"Tom & Jerry's"</b> ${uniqueItemName("markup")}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    const li = items.item(name);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    await expect(li).toHaveText(name);
    expect(await li.evaluate((el) => el.children.length)).toBe(0);
  });
});
