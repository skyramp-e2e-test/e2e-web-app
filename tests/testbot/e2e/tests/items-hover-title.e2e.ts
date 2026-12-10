// The Items page shows each item's full name as its hover text (title), and the list otherwise works as before.
// Items these tests create are removed by .skyramp/cleanup/delete-hover-test-items.sh: the app has no delete endpoint.
import { checkRequestPayload, expect, newSkyrampPlaywrightPage, test } from "@skyramp/skyramp";
import { createItem, Item, ItemsPage } from "../items-page";

test.describe("Items page hover text", () => {
  let items: ItemsPage;

  test.beforeEach(async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    page.setDefaultTimeout(15000);
    items = new ItemsPage(page);
  });

  /** Adds an item through the form; returns the created item and the list the page reloaded after it. */
  async function addViaForm(name: string): Promise<{ created: Item; listed: Item[] }> {
    await items.newItemInput.fill(name);
    const post = items.page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items");
    const listed = await items.nextListLoad(() => items.addItemButton.click());
    const response = await post;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    return { created: (await response.json()) as Item, listed };
  }

  test("every row carries its own full name as its title", async ({ request }) => {
    const ts = Date.now();
    const alpha = await createItem(request, `Hover alpha ${ts}`);
    const beta = await createItem(request, `Hover beta ${ts}`);

    const listed = await items.open();
    expect(listed.map((i) => i.id)).toEqual(expect.arrayContaining([alpha.id, beta.id]));
    // Every row, in order, has its own item's name as text and title.
    await expect.poll(() => items.rowTexts()).toEqual(listed.map((i) => [i.name, i.name]));
    await expect(items.rowNamed(`Hover alpha ${ts}`)).toHaveAttribute("title", `Hover alpha ${ts}`);
    await expect(items.rowNamed(`Hover beta ${ts}`)).toHaveAttribute("title", `Hover beta ${ts}`);

    const alphaRow = items.rowNamed(`Hover alpha ${ts}`);
    await alphaRow.hover();
    await expect(alphaRow).toHaveAttribute("title", `Hover alpha ${ts}`);
  });

  test("a 500-character name is the whole hover text", async ({ request }) => {
    const name = "Long item " + "x".repeat(490);
    expect(name).toHaveLength(500);
    await createItem(request, name);

    await items.open();
    const row = items.rowNamed(name);
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute("title", name);
    const title = await row.getAttribute("title");
    expect(title).toHaveLength(500);
    expect(title?.slice(-1)).toBe("x");
  });

  test("markup, quotes, ampersand and non-ASCII characters are shown literally on hover", async ({ request }) => {
    const name = `<b>Bold</b> "quoted" & 'apos' café 🍕`;
    await createItem(request, name);

    await items.open();
    const row = items.rowNamed(name);
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute("title", name);
    await expect(row.locator("*")).toHaveCount(0);
  });

  test("an item added through the form has its full name as hover text without a reload", async () => {
    const name = `Added via form ${Date.now()}`;
    await items.open();
    await addViaForm(name);

    const row = items.rowNamed(name);
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute("title", name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
  });

  test("a name with surrounding spaces shows the trimmed name as hover text", async ({ request }) => {
    const ts = Date.now();
    const created = await createItem(request, `   Padded item ${ts}   `);
    expect(created.name).toBe(`Padded item ${ts}`);

    await items.open();
    const row = items.rowNamed(`Padded item ${ts}`);
    await expect(row).toHaveText(`Padded item ${ts}`);
    await expect(row).toHaveAttribute("title", `Padded item ${ts}`);
  });

  test("rows keep their name as text, in id order, and earlier rows are unchanged after an add", async () => {
    const name = `Order check ${Date.now()}`;
    await items.open();
    const before = await items.rowTexts();

    const { created, listed } = await addViaForm(name);
    const after = await items.rowTexts();

    // Rows that were there before keep their text and title, in the same order, at the top of the list.
    expect(after.slice(0, before.length)).toEqual(before);
    // Every row shows its item's name as text and title, in the order the API returns them (id order).
    expect(after).toEqual(listed.map((i) => [i.name, i.name]));
    const ids = listed.map((i) => i.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    // The new item is one new row after the earlier ones (others' items added meanwhile may also follow).
    expect(after.slice(before.length).filter(([text]) => text === name)).toEqual([[name, name]]);
    expect(listed.findIndex((i) => i.id === created.id)).toBeGreaterThanOrEqual(before.length);
  });
});
