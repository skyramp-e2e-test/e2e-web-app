// The Items page shows each item's full name on hover: each list item's title is its stored name (EWA-6).
// Items cannot be deleted through the app (it has no delete route), so each name carries a run tag to keep runs apart.
import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, runTag } from "../pages/items-page";

const LONG_NAME = "Walk long item " + "abcdefghij".repeat(20) + " END";

test.describe("Items page hover text", () => {
  test("every item listed on page load has its own name as hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = runTag();
    const alpha = `Hover alpha ${tag}`;
    const beta = `Hover beta ${tag}`;
    const a = await createItem(request, alpha);
    const b = await createItem(request, beta);

    const items = new ItemsPage(page);
    const listed = await items.goto();

    // Every li, in the order GET /api/items returned them, carries that item's name as title and text.
    await expect(items.items).toHaveCount(listed.length);
    const shown = await items.items.evaluateAll((lis) => lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })));
    expect(shown).toEqual(listed.map((i) => ({ title: i.name, text: i.name })));

    for (const name of [alpha, beta]) {
      const item = items.itemsNamed(name);
      await expect(item).toHaveCount(1);
      await items.expectHoverShowsName(item, name);
      await expect(page.getByTitle(name, { exact: true })).toHaveCount(1);
    }
    // Alpha (created first) is listed before beta.
    const ids = listed.map((i) => i.id);
    expect(ids.indexOf(a.id)).toBeLessThan(ids.indexOf(b.id));
    expect(shown[ids.indexOf(a.id)].title).toBe(alpha);
    expect(shown[ids.indexOf(b.id)].title).toBe(beta);
  });

  test("item added through the form shows its stored name on hover without reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = runTag();
    const name = `Form hover item ${tag}`;
    const items = new ItemsPage(page);
    await items.goto();

    const first = await items.add(name);
    expect(first.body).toEqual({ name });
    expect(first.status).toBe(201);
    const added = items.itemsNamed(name);
    await expect(added).toHaveCount(1);
    await items.expectHoverShowsName(added, name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();

    const padded = `   Probe padded ${tag}   `;
    const trimmed = `Probe padded ${tag}`;
    const second = await items.add(padded);
    expect(second.body).toEqual({ name: padded });
    expect(second.status).toBe(201);
    const paddedItem = items.itemsNamed(trimmed);
    await expect(paddedItem).toHaveCount(1);
    await items.expectHoverShowsName(paddedItem, trimmed);
    await expect(page.getByTitle(padded, { exact: true })).toHaveCount(0);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });

  test("long item name is shown in full on hover", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    expect(LONG_NAME.length).toBe(219);
    const items = new ItemsPage(page);
    await items.goto();
    // The name is fixed by the requirement, so earlier runs may have left the same name: ours is the newest.
    const before = await items.itemsNamed(LONG_NAME).count();
    const res = await items.add(LONG_NAME);
    expect(res.body).toEqual({ name: LONG_NAME });
    expect(res.status).toBe(201);
    await expect(items.itemsNamed(LONG_NAME)).toHaveCount(before + 1);
    // Every item named LONG_NAME, ours included, carries the whole 219-character name ending " END" as its title.
    await expect(items.itemsTitled(LONG_NAME)).toHaveCount(before + 1);
    expect(LONG_NAME.endsWith(" END")).toBe(true);
  });

  test("name with markup and quotes is shown literally on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Probe ${runTag()}</b> "q" & 's'`;
    await createItem(request, name);
    const items = new ItemsPage(page);
    await items.goto();
    const item = items.itemsNamed(name);
    await expect(item).toHaveCount(1);
    await items.expectHoverShowsName(item, name);
    expect(await item.evaluate((li) => li.childElementCount)).toBe(0);
  });

  test("padded name added through the form keeps its trimmed title after reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const trimmed = `Probe padded ${runTag()}`;
    const items = new ItemsPage(page);
    await items.goto();
    await items.add(`   ${trimmed}   `);
    const item = items.itemsNamed(trimmed);
    await expect(item).toHaveCount(1);
    await items.expectHoverShowsName(item, trimmed);

    await page.reload();
    await expect(item).toHaveCount(1);
    await items.expectHoverShowsName(item, trimmed);
  });

  test("unicode name is shown exactly on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Probe ünïcødé 漢字 🚀 ${runTag()}`;
    await createItem(request, name);
    const items = new ItemsPage(page);
    await items.goto();
    const item = items.itemsNamed(name);
    await expect(item).toHaveCount(1);
    await items.expectHoverShowsName(item, name);
  });
});
