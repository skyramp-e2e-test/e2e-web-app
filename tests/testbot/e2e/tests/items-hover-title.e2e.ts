// Each item on the Items page carries its full name as its hover title (the title attribute).
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, runTag } from "../support/items-page";

test.describe("Items page hover title", () => {
  test("every stored item has its full name as hover title, in API order", async ({ page, request }) => {
    const tag = runTag();
    const alpha = `Alpha hover item ${tag}`;
    const beta = `Beta hover item ${tag}`;
    expect((await createItem(request, alpha)).name).toBe(alpha);
    expect((await createItem(request, beta)).name).toBe(beta);

    const items = new ItemsPage(page);
    const api = await items.open();
    const names = api.map((i) => i.name);
    expect(names).toContain(alpha);
    expect(names).toContain(beta);

    // Same count, same order, and each entry's title and text equal the stored name.
    await expect.poll(() => items.entries()).toEqual(names.map((name) => ({ text: name, title: name })));

    await items.item(alpha).hover();
    await expect(items.item(alpha)).toHaveAttribute("title", alpha);
    await expect(items.item(beta)).toHaveAttribute("title", beta);
  });

  test("a very long item name is given in full in the hover title", async ({ page, request }) => {
    const name = `Long-${runTag()}-${"x".repeat(500)}-END`;
    expect((await createItem(request, name)).name).toBe(name);

    const items = new ItemsPage(page);
    await items.open();
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    expect(await entry.getAttribute("title")).toHaveLength(name.length);
    expect((await entry.getAttribute("title"))?.endsWith("-END")).toBe(true);
  });

  test("a name with markup, quotes, ampersands and non-ASCII is shown in the title exactly as stored", async ({ page, request }) => {
    const name = `<b>bold</b> & "quoted" 'single' émoji 🎉 ${runTag()}`;
    expect((await createItem(request, name)).name).toBe(name);

    const items = new ItemsPage(page);
    await items.open();
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(name);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    await expect(entry.locator("b")).toHaveCount(0);
  });

  test("an item added through the form gets its trimmed full name as hover title without a reload", async ({ page }) => {
    const stored = `Form added item ${runTag()}`;
    const typed = `  ${stored}  `;
    const items = new ItemsPage(page);
    await items.open();
    await expect(items.item(stored)).toHaveCount(0);
    // Marks this document so a reload would be seen.
    await items.page.evaluate(() => ((window as unknown as { noReload: boolean }).noReload = true));

    const body = await items.addItem(typed);
    checkRequestPayload(body, { name: typed });

    const entry = items.item(stored);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(stored);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", stored);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
    expect(await items.page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);
  });

  test("the hover title of an added item is still there after a reload", async ({ page }) => {
    const stored = `Form added item ${runTag()}`;
    const items = new ItemsPage(page);
    await items.open();
    await items.addItem(`  ${stored}  `);
    await expect(items.item(stored)).toHaveCount(1);

    const api = await items.reload();
    const saved = api.filter((i) => i.name === stored);
    expect(saved).toHaveLength(1);
    const entry = items.item(stored);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(stored);
    await expect(entry).toHaveAttribute("title", stored);
    // It sits where the API lists it.
    await expect.poll(async () => (await items.entries()).findIndex((e) => e.text === stored)).toBe(api.findIndex((i) => i.name === stored));
  });
});
