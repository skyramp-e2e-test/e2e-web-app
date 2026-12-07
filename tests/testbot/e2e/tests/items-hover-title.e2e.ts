// The Items page gives each item's full name on hover: every list entry carries a title attribute
// equal to the stored name (public/items.html, loadItems). The native tooltip is drawn by the
// browser, so these tests assert the title attribute that it shows.
//
// The app has no endpoint that deletes items, so the items these tests create stay in the app;
// each name carries a unique suffix so a test finds only its own.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, uniqueSuffix } from "../pages/items-page";

test.describe("Items page: full item name on hover", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("an item stored before the page loads has its full name as its hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Hover existing ${uniqueSuffix()}`;
    const stored = await createItem(request, name);
    expect(stored.name).toBe(name);

    const items = new ItemsPage(page);
    await items.goto();
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(name);
    await expect(entry).toHaveAttribute("title", name);

    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    await expect(entry).toHaveText(name);
  });

  test("an item added through the form shows its trimmed full name on hover without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Hover new ${uniqueSuffix()}`;
    const items = new ItemsPage(page);
    await items.goto();

    const body = await items.addItem(`  ${name}  `);
    checkRequestPayload(body, { name: `  ${name}  ` });

    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(name);
    await expect(entry).toHaveAttribute("title", name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);

    await page.reload();
    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveAttribute("title", name);
  });

  test("a long item name is given in full on hover, not cut off", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name =
      "Quarterly inventory reconciliation report for the north-east regional distribution warehouse, " +
      `including all pallets, returns and damaged stock awaiting write-off approval ${uniqueSuffix()}`;
    expect(name.length).toBeGreaterThanOrEqual(160);
    const items = new ItemsPage(page);
    await items.goto();

    const body = await items.addItem(name);
    checkRequestPayload(body, { name });

    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveText(name);
    await expect(entry).toHaveAttribute("title", name);
    expect((await entry.getAttribute("title"))?.length).toBe(name.length);

    await page.reload();
    const reloaded = items.item(name);
    await expect(reloaded).toHaveAttribute("title", name);
    expect((await reloaded.getAttribute("title"))?.length).toBe(name.length);
  });

  test("a name with markup and quote characters is shown on hover as literal text", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Bold</b> "quoted" & 'apos' ${uniqueSuffix()}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveAttribute("title", name);
    await expect(entry).toHaveText(name);
    expect(await entry.evaluate((li) => li.childElementCount)).toBe(0);
    expect(await entry.innerHTML()).toBe(name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
  });

  test("every item in the list carries its own name on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const suffix = uniqueSuffix();
    const a = await createItem(request, `Hover A ${suffix}`);
    const b = await createItem(request, `Hover B ${suffix}`);

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.item(b.name)).toHaveCount(1);

    // The page lists GET /api/items in id order. Other tests may add items after the page
    // loaded, so the API's list read now starts with exactly what the page shows.
    const entries = await items.items.evaluateAll((lis) =>
      lis.map((li) => ({ text: li.textContent, title: li.getAttribute("title") })),
    );
    const stored = await listItems(request);
    expect(entries.length).toBeGreaterThanOrEqual(2);
    expect(stored.length).toBeGreaterThanOrEqual(entries.length);
    expect(entries).toEqual(stored.slice(0, entries.length).map((it) => ({ text: it.name, title: it.name })));

    await expect(items.item(a.name)).toHaveAttribute("title", a.name);
    await expect(items.item(b.name)).toHaveAttribute("title", b.name);
  });
});
