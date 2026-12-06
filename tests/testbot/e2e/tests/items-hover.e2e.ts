// Items page: each listed item shows its full name as its hover title, and keeps its name as visible text.
// Drafted with the Skyramp walk helper, then extended by hand (the walk records no hover).
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, uniqueSuffix } from "../items-page";

test.describe("Items page hover title", () => {
  test("every item carries its own full name as its hover title", async ({ page, request }) => {
    const ts = uniqueSuffix();
    const nameA = `Hover A ${ts}`;
    const nameB = `Hover B ${ts}`;
    await createItem(request, nameA);
    await createItem(request, nameB);

    const items = new ItemsPage(page);
    const loaded = await items.open();

    for (const name of [nameA, nameB]) {
      const item = items.item(name);
      await expect(item).toHaveCount(1);
      await expect(item).toHaveText(name);
      await item.hover();
      await expect(item).toHaveAttribute("title", name);
    }

    // Every listed item: its title is exactly the name GET /api/items gave for it, and equals its visible text.
    const rows = await items.titlesAndTexts();
    expect(rows.map((r) => r.title)).toEqual(loaded.map((i) => i.name));
    for (const row of rows) expect(row.title).toBe(row.text);
  });

  test("a 300-character name is given in full in the hover title", async ({ page, request }) => {
    const prefix = `Long ${uniqueSuffix()} `;
    const name = prefix + "x".repeat(300 - prefix.length);
    expect(name).toHaveLength(300);
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.open();

    const item = items.itemByTitle(name);
    await expect(item).toHaveCount(1);
    await item.hover();
    await expect(item).toHaveAttribute("title", name);
    expect(await item.getAttribute("title")).toHaveLength(300);
  });

  test("a name with HTML-special characters and quotes is shown literally in the hover title", async ({ page, request }) => {
    const name = `<b>x</b> & "q" 's ${uniqueSuffix()}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.open();

    const item = items.itemByTitle(name);
    await expect(item).toHaveCount(1);
    await expect(item).toHaveAttribute("title", name);
    expect(await item.textContent()).toBe(name);
    await expect(item.locator("b")).toHaveCount(0);
  });

  test("an item added through the form gets its hover title at once and keeps it after a reload", async ({ page }) => {
    const name = `Added hover ${uniqueSuffix()}`;
    const items = new ItemsPage(page);
    await items.open();

    await items.newItemInput.fill(`  ${name}  `);
    const posted = items.page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    await items.addItemButton.click();
    const response = await posted;
    // Validate request payload
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(name);

    // The new item is the last in the list, with the stored (trimmed) name as text and title, without a reload.
    const last = items.items.last();
    await expect(last).toHaveText(name);
    await expect(last).toHaveAttribute("title", name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();

    await items.open();
    await expect(items.itemByTitle(name)).toHaveCount(1);
    await expect(items.itemByTitle(name)).toHaveText(name);
  });

  test("each listed item still shows its name as text, found by its test id, in API order", async ({ page, request }) => {
    // At least one item to list, whatever the app held before.
    const name = `Hover A ${uniqueSuffix()}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    const loaded = await items.open();

    expect(loaded.map((i) => i.name)).toContain(name);
    await expect(items.items).toHaveText(loaded.map((i) => i.name));
    expect(await items.items.allTextContents()).toEqual(loaded.map((i) => i.name));
  });
});
