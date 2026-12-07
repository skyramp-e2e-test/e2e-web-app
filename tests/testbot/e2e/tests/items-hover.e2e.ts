// Items page: each list entry shows the item's full name as its tooltip (title) on hover,
// and the list still shows every item by name in stored order.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItemViaApi, listItemsViaApi, uniqueSuffix } from "../pages/items-page";

const LONG_NAME =
  "Quarterly inventory reconciliation report for the northwest regional warehouse, including " +
  "adjustments for damaged goods, supplier returns, cycle count variances, and pending transfers " +
  "between distribution centers, prepared for the finance and operations review meeting scheduled " +
  "at the end of the fiscal quarter";

test.describe("Items page tooltip", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("an item stored before the page loads shows its full name on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `Hover seed ${uniqueSuffix()}`;
    await createItemViaApi(request, name);

    await items.open();
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    await expect(entry).toHaveText(name);
  });

  test("an item added through the form shows its stored name on hover, without and after a reload", async ({
    page,
    request,
  }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `Spaced name ${uniqueSuffix()}`;
    await items.open();
    const navigations: string[] = [];
    page.on("framenavigated", (f) => {
      if (f === page.mainFrame()) navigations.push(f.url());
    });

    await test.step("add the item through the form", async () => {
      const { body } = await items.addItem(`  ${name}  `);
      checkRequestPayload(body, { name: `  ${name}  ` });
      await expect(items.nameInput).toHaveValue("");
      await expect(items.error).toBeHidden();
    });

    await test.step("hover the new entry without reloading", async () => {
      const entry = items.item(name);
      await expect(entry).toHaveCount(1);
      await entry.hover();
      await expect.soft(entry).toHaveAttribute("title", name);
      await expect.soft(entry).toHaveText(name);
      const stored = (await listItemsViaApi(request)).filter((i) => i.name === name);
      expect.soft(stored.map((i) => i.name)).toEqual([name]);
      expect.soft(navigations).toEqual([]);
    });

    await test.step("reload the page and hover the same entry", async () => {
      await items.open();
      const entry = items.item(name);
      await expect(entry).toHaveCount(1);
      await entry.hover();
      await expect(entry).toHaveAttribute("title", name);
    });
  });

  test("the tooltip holds the whole of a long name", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `${LONG_NAME} ${uniqueSuffix()}`;
    expect(name.length).toBeGreaterThan(300);
    await items.open();

    const { body } = await items.addItem(name);
    checkRequestPayload(body, { name });
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    const title = await entry.getAttribute("title");
    expect(title?.length).toBe(name.length);
  });

  test("a name with HTML-like and special characters is shown as literal text in the tooltip", async ({
    page,
  }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `<b>Bold</b> & "quoted" été ${uniqueSuffix()}`;
    await items.open();

    const { body } = await items.addItem(name);
    checkRequestPayload(body, { name });
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    await expect(entry).toHaveText(name);
    // The markup in the name is not parsed: the entry holds text only, no <b> or other child element.
    await expect(entry).toHaveJSProperty("childElementCount", 0);
  });

  test("every item carries its own name on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const suffix = uniqueSuffix();
    const first = `First hover item ${suffix}`;
    const second = `Second hover item ${suffix}`;
    await createItemViaApi(request, first);
    await createItemViaApi(request, second);

    await items.open();
    for (const name of [first, second]) {
      const entry = items.item(name);
      await expect(entry).toHaveCount(1);
      await entry.hover();
      await expect.soft(entry).toHaveAttribute("title", name);
    }
    const entries = await items.entries();
    expect(entries.length).toBeGreaterThanOrEqual(2);
    for (const { text, title } of entries) {
      expect.soft(title, `title of the entry "${text}"`).toBe(text);
    }
  });

  test("the list shows every item by name in the order the API returns them", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const suffix = uniqueSuffix();
    const mine = [`Order A ${suffix}`, `Order B ${suffix}`, `Order C ${suffix}`];
    let lastId = 0;
    for (const name of mine) lastId = (await createItemViaApi(request, name)).id;

    await items.open();
    // Items other tests add later get larger ids: the list up to the last item made here is fixed.
    const { shown, stored } = await items.textsUpTo(request, lastId);
    expect(stored.slice(-3)).toEqual(mine);
    expect(shown).toEqual(stored);
    expect(shown.filter((t) => t.endsWith(suffix))).toEqual(mine);
  });
});
