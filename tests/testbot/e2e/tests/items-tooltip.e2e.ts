// Each entry of the Items list shows its item's full name as its hover tooltip (title).
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, runId } from "../support/items-page";

test.describe("Items list hover tooltip", () => {
  test.beforeEach(({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("each entry's title is its item's name, and hovering keeps it", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    const names = [`Hover alpha ${id}`, `Hover beta ${id}`];
    for (const name of names) await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();

    for (const name of names) {
      const entry = items.entry(name);
      await expect(entry).toHaveCount(1);
      await expect(entry).toHaveText(name);
      await expect(entry).toHaveAttribute("title", name);
      await entry.hover();
      await expect(entry).toHaveAttribute("title", name);
    }

    // One entry per stored item, and every entry's tooltip is its own text.
    await expect(async () => {
      await items.goto();
      const stored = await listItems(request);
      await expect(items.entries).toHaveCount(stored.length);
      const shown = await items.readEntries();
      expect(shown.filter((e) => e.title !== e.text)).toEqual([]);
    }).toPass({ timeout: 20000 });
  });

  test("every entry's title and text equal its item's name, in id order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    await createItem(request, `Hover alpha ${id}`);
    await createItem(request, `Hover beta ${id}`);

    const items = new ItemsPage(page);
    await expect(async () => {
      const stored = await listItems(request);
      await items.goto();
      await expect(items.entries).toHaveCount(stored.length);
      const shown = await items.readEntries();
      expect(shown).toEqual(stored.map((item) => ({ title: item.name, text: item.name })));
    }).toPass({ timeout: 20000 });
  });

  test("a 300-character name is given whole in the tooltip", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    const name = id.padEnd(300, "x");
    expect(name).toHaveLength(300);
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    const entry = items.entry(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(name);
    await expect(entry).toHaveAttribute("title", name);
    expect(await entry.getAttribute("title")).toHaveLength(300);
  });

  test("a name with markup and quotes is shown as literal text in the tooltip", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Tom & "Jerry" 'O'</b> ${runId()}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    const entry = items.entry(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveAttribute("title", name);
    await expect(entry).toHaveText(name);
    await expect.poll(() => items.boldElementsIn(name)).toBe(0);
  });

  test("an item added through the form gets its tooltip at once and keeps it after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Added via form ${runId()}`;
    const items = new ItemsPage(page);
    await items.goto();

    await items.newItem.fill(`  ${name}  `);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    expect(response.status()).toBe(201);

    await expect(items.entry(name)).toHaveText(name);
    await expect(items.entry(name)).toHaveAttribute("title", name);
    await expect.poll(() => items.lastEntry()).toEqual({ title: name, text: name });

    await page.reload();
    const entry = items.entry(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveAttribute("title", name);
  });
});
