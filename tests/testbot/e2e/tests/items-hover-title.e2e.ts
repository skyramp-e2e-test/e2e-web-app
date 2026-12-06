// Drafted with the Skyramp walk helper, then fitted to the ItemsPage page object.
// Each /items entry shows its full name on hover: the li title attribute is the item's name.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, expectListMatchesApi, listItems, uniqueTag } from "../pages/items-page";

test.describe("Items page: full item name on hover", () => {
  test("every listed item has its full name as its title", async ({ page, request }) => {
    const tag = uniqueTag();
    const alpha = `Hover alpha ${tag}`;
    const beta = `Hover beta ${tag}`;
    await createItem(request, alpha);
    await createItem(request, beta);

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.item(alpha)).toHaveCount(1);
    await expect(items.item(beta)).toHaveCount(1);

    await expect(items.item(alpha)).toHaveAttribute("title", alpha);
    await expect(items.item(beta)).toHaveAttribute("title", beta);
    expect(await items.item(alpha).getAttribute("title")).toBe(alpha);
    expect(await items.item(beta).getAttribute("title")).toBe(beta);

    // Every entry: title equals its own text, and the texts are the API's names in id order.
    await expectListMatchesApi(items, request);

    await items.item(alpha).hover();
    await expect(items.item(alpha)).toHaveAttribute("title", alpha);
  });

  test("a 300-character name is the whole title", async ({ page, request }) => {
    const prefix = `Long-${uniqueTag()}`;
    const name = prefix + "x".repeat(300 - prefix.length);
    expect(name.length).toBe(300);
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.item(name)).toHaveCount(1);
    const title = await items.item(name).getAttribute("title");
    expect(title).toBe(name);
    expect(title?.length).toBe(300);
  });

  test("an item added through the form has its trimmed name as title, before and after reload", async ({ page, request }) => {
    const name = `Added via form ${uniqueTag()}`;
    const items = new ItemsPage(page);
    await items.goto();
    const before = (await items.entries()).length;

    const body = await items.addItem(`  ${name}  `);
    checkRequestPayload(body, { name: `  ${name}  ` });

    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveAttribute("title", name);
    // Stored trimmed; the new entry comes after every entry listed before the add (the list is in id order;
    // other tests may add items too, so it is the last of this test's view, not checked against later ones).
    const stored = (await listItems(request)).find((i) => i.name === name);
    expect(stored?.name).toBe(name);
    const after = await items.entries();
    const index = after.findIndex((e) => e.text === name);
    expect(index).toBeGreaterThanOrEqual(before);
    expect(after[index]).toEqual({ text: name, title: name });
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();

    await items.reload();
    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveAttribute("title", name);
  });

  test("a name with HTML-like and quote characters is the literal title", async ({ page, request }) => {
    const name = `Tag <b>bold</b> & "quotes" 'single' ${uniqueTag()}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveAttribute("title", name);
    expect(await items.item(name).getAttribute("title")).toBe(name);
    await expect(items.item(name).locator("b")).toHaveCount(0);
  });
});
