// Items list: each item shows its full name on hover (EWA-6) and keeps rendering as before (R1).
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItem, expect, test, uniqueName } from "../support/items-page";

test.describe("Items list hover tooltip", () => {
  test("each seeded item has a title equal to its name, also on hover", async ({ page, request }) => {
    const nameA = uniqueName("Hover A");
    const nameB = uniqueName("Hover B");
    await createItem(request, nameA);
    await createItem(request, nameB);

    const items = new ItemsPage(page);
    const loaded = await items.open();
    expect(loaded.map((i) => i.name)).toEqual(expect.arrayContaining([nameA, nameB]));

    for (const name of [nameA, nameB]) {
      const li = items.item(name);
      await expect(li).toHaveCount(1);
      await expect(li).toHaveText(name);
      await expect(li).toHaveAttribute("title", name);
    }

    const a = items.item(nameA);
    await a.hover();
    await expect(a).toHaveAttribute("title", nameA);
  });

  test("the tooltip holds the whole 300-character name", async ({ page, request }) => {
    const prefix = `Long-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-`;
    const longName = prefix.padEnd(300, "x");
    expect(longName).toHaveLength(300);
    const stored = await createItem(request, longName);
    expect(stored.name).toBe(longName);

    const items = new ItemsPage(page);
    await items.open();
    const li = items.item(longName);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveText(longName);
    await expect(li).toHaveAttribute("title", longName);
    const title = await li.getAttribute("title");
    expect(title).toHaveLength(300);
    expect(title).not.toContain("…");
  });

  test("a name with markup and quotes shows literally in the tooltip", async ({ page, request }) => {
    const name = `<b>Bold</b> & "Quotes" 'apos' ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.open();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveText(name);
    await expect(li).toHaveAttribute("title", name);
    await expect(li.locator("b")).toHaveCount(0);
  });

  test("an item added through the form gets its tooltip without a reload", async ({ page }) => {
    const name = uniqueName("Added via form");
    const items = new ItemsPage(page);
    await items.open();

    await items.newItemInput.fill(`  ${name}  `);
    const posted = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
    const reloadedList = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await items.addButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(name);
    const listed = await reloadedList;

    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveText(name);
    await expect(li).toHaveAttribute("title", name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();

    // Every listed item, the earlier ones included, carries its own name as its tooltip.
    const shown = await items.textsAndTitles();
    expect(shown.length).toBe((await listed.json()).length);
    for (const { text, title } of shown) expect(title).toBe(text);
  });

  test("the tooltip of an added item persists after a reload", async ({ page }) => {
    const name = uniqueName("Added via form");
    const items = new ItemsPage(page);
    await items.open();
    await items.newItemInput.fill(`  ${name}  `);
    await items.addButton.click();
    await expect(items.item(name)).toHaveAttribute("title", name);

    const loaded = await items.reload();
    expect(loaded.map((i) => i.name)).toContain(name);
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveText(name);
    await expect(li).toHaveAttribute("title", name);
  });

  test("the list still shows one li per item with its name, in id order", async ({ page, request }) => {
    await createItem(request, uniqueName("Order A"));
    await createItem(request, uniqueName("Order B"));
    const items = new ItemsPage(page);
    const loaded = await items.open();

    const ids = loaded.map((i) => i.id);
    expect(ids).toEqual([...ids].sort((x, y) => x - y));
    await expect(items.items).toHaveCount(loaded.length);
    expect(await items.items.allTextContents()).toEqual(loaded.map((i) => i.name));
  });

  test("every listed item's tooltip is its own name", async ({ page, request }) => {
    const nameA = uniqueName("Tooltip A");
    const nameB = uniqueName("Tooltip B");
    await createItem(request, nameA);
    await createItem(request, nameB);
    const items = new ItemsPage(page);
    const loaded = await items.open();

    await expect(items.item(nameB)).toHaveCount(1);
    const shown = await items.textsAndTitles();
    expect(shown.map((s) => s.title)).toEqual(loaded.map((i) => i.name));
    for (const { text, title } of shown) expect(title).toBe(text);
  });
});
