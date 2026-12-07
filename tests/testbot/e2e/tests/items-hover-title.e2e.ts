import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem } from "../pages/items-page";

// Items have no delete endpoint (src/app.js), so every name is unique to the run and found by the value sent.
const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

test.describe("Items page: full item name on hover", () => {
  let itemsPage: ItemsPage;

  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
    page = newSkyrampPlaywrightPage(page);
    itemsPage = new ItemsPage(page);
  });

  test("an item stored before the page loads has its full name as its hover title", async () => {
    const name = `Hover item ${unique()}`;
    const stored = await test.step("create the item through the API", () => createItem(itemsPage.page, name));
    expect(stored.name).toBe(name);

    await test.step("open /items and hover the item", async () => {
      await itemsPage.goto();
      await expect(itemsPage.item(name)).toHaveCount(1);
      await itemsPage.item(name).hover();
    });

    await test.step("its title is exactly the stored name", async () => {
      await expect(itemsPage.item(name)).toHaveAttribute("title", name);
      await expect(itemsPage.item(name)).toHaveText(name);
    });
  });

  test("a 300-character name is given in full in the hover title", async () => {
    const prefix = `Long name ${unique()} `;
    const name = prefix + "x".repeat(300 - prefix.length);
    expect(name).toHaveLength(300);
    const stored = await test.step("create the item through the API", () => createItem(itemsPage.page, name));
    expect(stored.name).toBe(name);

    await test.step("open /items and hover the item", async () => {
      const loaded = await itemsPage.goto();
      expect(loaded.find((i) => i.id === stored.id)?.name).toBe(name);
      await expect(itemsPage.item(name)).toHaveCount(1);
      await itemsPage.item(name).hover();
    });

    await test.step("its title holds all 300 characters", async () => {
      await expect(itemsPage.item(name)).toHaveAttribute("title", name);
      await expect(itemsPage.item(name)).toHaveText(name);
      expect(await itemsPage.item(name).getAttribute("title")).toHaveLength(300);
    });
  });

  test("a name with HTML-special and quote characters shows literally in the hover title", async () => {
    const name = `Tom's "<b>bold</b>" & co ${unique()}`;
    const stored = await test.step("create the item through the API", () => createItem(itemsPage.page, name));
    expect(stored.name).toBe(name);

    await test.step("open /items and hover the item", async () => {
      await itemsPage.goto();
      await expect(itemsPage.item(name)).toHaveCount(1);
      await itemsPage.item(name).hover();
    });

    await test.step("title is the literal name and no markup is rendered", async () => {
      await expect(itemsPage.item(name)).toHaveAttribute("title", name);
      await expect(itemsPage.item(name)).toHaveText(name);
      await expect(itemsPage.item(name).locator("*")).toHaveCount(0);
    });
  });

  test("an item added through the form gets its full-name title without a reload", async () => {
    const name = `Added via form ${unique()}`;
    const typed = `  ${name}  `;

    await test.step("open /items and mark the loaded document", async () => {
      await itemsPage.goto();
      await itemsPage.page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));
    });

    await test.step("submit the name with surrounding spaces", async () => {
      const response = await itemsPage.add(typed);
      checkRequestPayload(response.request().postDataJSON(), { name: typed });
      expect(response.status()).toBe(201);
      expect((await response.json()).name).toBe(name);
    });

    await test.step("the new entry shows the trimmed name as text and title, on the same document", async () => {
      await expect(itemsPage.item(name)).toHaveCount(1);
      await itemsPage.item(name).hover();
      await expect(itemsPage.item(name)).toHaveText(name);
      await expect(itemsPage.item(name)).toHaveAttribute("title", name);
      expect(await itemsPage.page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
    });
  });

  test("every item carries its own name as title and text, in the order the API returns", async () => {
    const run = unique();
    const a = await test.step("create item A", () => createItem(itemsPage.page, `Tooltip A ${run}`));
    const b = await test.step("create item B", () => createItem(itemsPage.page, `Tooltip B ${run}`));

    const loaded = await test.step("open /items", () => itemsPage.goto());

    await test.step("the page lists what GET /api/items returned, in that order", async () => {
      const ia = loaded.findIndex((i) => i.id === a.id);
      const ib = loaded.findIndex((i) => i.id === b.id);
      expect(ia).toBeGreaterThanOrEqual(0);
      expect(ib).toBeGreaterThan(ia);
      await expect(itemsPage.items).toHaveCount(loaded.length);
      await expect(itemsPage.items).toHaveText(loaded.map((i) => i.name));
    });

    await test.step("each entry's title is its own name", async () => {
      const titles = await itemsPage.items.evaluateAll((els) => els.map((el) => el.getAttribute("title")));
      expect(titles).toEqual(loaded.map((i) => i.name));
      await expect(itemsPage.item(a.name)).toHaveAttribute("title", a.name);
      await expect(itemsPage.item(b.name)).toHaveAttribute("title", b.name);
    });
  });
});
