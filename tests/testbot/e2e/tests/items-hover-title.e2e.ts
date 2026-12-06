// The Items page gives each item its full name as a hover title (li[title]), and still lists
// each item's name as its text with data-testid=item, in id order.
// Drafted from Skyramp walks (add_item_title.spec.ts, load_titles.spec.ts), then fitted to the page object.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, createItem, runToken, uiCredentials } from "../pages/items-page";

test.describe("Items page hover titles", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000);
    page.setDefaultTimeout(15_000);
  });

  test("every listed item has its own full name as hover title on load", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const run = runToken();
    const alpha = await createItem(page.request, `Alpha ${run}`);
    const beta = await createItem(page.request, `Beta ${run}`);
    const items = new ItemsPage(page);
    const loaded = await items.goto();

    await test.step("Alpha and Beta rows each carry their own name as title", async () => {
      await items.row(alpha.name).hover();
      await expect.soft(items.row(alpha.name)).toHaveAttribute("title", `Alpha ${run}`);
      await items.row(beta.name).hover();
      await expect.soft(items.row(beta.name)).toHaveAttribute("title", `Beta ${run}`);
    });

    await test.step("every row's title equals its text and the name GET /api/items gave, row by row", async () => {
      const rows = await items.rowTextsAndTitles();
      const expected = loaded.map((i) => [i.name, i.name]);
      expect.soft(rows).toEqual(expected);
    });
  });

  test("an item added through the form gets its own name as title without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const run = runToken();
    const name = `Hover check ${run}`;
    const login = new LoginPage(page);
    const { email, password } = uiCredentials();
    await login.goto();
    await login.signInAs(email, password);
    const items = new ItemsPage(page);
    await expect(items.userStatus()).toHaveText(`Signed in as ${email}`);
    const before = await items.rowTextsAndTitles();
    const loadsBefore: string[] = [];
    page.on("load", () => loadsBefore.push(page.url()));

    const { created, items: after } = await items.add(name);

    await test.step("the new row shows the submitted name and has it as title", async () => {
      expect(created.name).toBe(name);
      await expect(items.row(name)).toHaveCount(1);
      await items.row(name).hover();
      await expect.soft(items.row(name)).toHaveText(name);
      await expect.soft(items.row(name)).toHaveAttribute("title", name);
      // The row comes after every row that was there before (the list is in id order).
      expect.soft(after.findIndex((i) => i.id === created.id)).toBeGreaterThanOrEqual(before.length);
      await expect.soft(items.newItem()).toHaveValue("");
      await expect.soft(items.error()).toBeHidden();
    });

    await test.step("earlier rows keep their own titles and the page was not reloaded", async () => {
      const rows = await items.rowTextsAndTitles();
      expect.soft(rows.slice(0, before.length)).toEqual(before);
      expect.soft(rows).toEqual(after.map((i) => [i.name, i.name]));
      expect.soft(loadsBefore).toEqual([]);
    });
  });

  test("a name over 300 characters is given whole in the hover title", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const run = runToken();
    const prefix = `Long ${run} `;
    const name = prefix + "L".repeat(316 - prefix.length);
    expect(name).toHaveLength(316);
    await createItem(page.request, name);
    const items = new ItemsPage(page);
    await items.goto();

    const row = items.row(name);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    expect((await row.getAttribute("title"))?.length).toBe(316);
  });

  test("a name with markup and quotes appears literally in the hover title", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const run = runToken();
    const name = `<b>Bold</b> & "quoted" 'item' ${run}`;
    await createItem(page.request, name);
    const items = new ItemsPage(page);
    await items.goto();

    const row = items.row(name);
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", name);
    await expect.soft(row).toHaveText(name);
    // No element (such as a <b>) is created inside the row: its markup-like text stays text.
    await expect.soft.poll(() => row.evaluate((el) => el.childElementCount)).toBe(0);
  });

  test("a name submitted with surrounding spaces shows the trimmed name as text and title", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const run = runToken();
    const items = new ItemsPage(page);
    await items.goto();

    const { created } = await items.add(`   Padded item ${run}   `);
    const stored = `Padded item ${run}`;
    expect(created.name).toBe(stored);
    const row = items.row(stored);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect.soft(row).toHaveText(stored);
    expect.soft(await row.textContent()).toBe(stored);
    await expect.soft(row).toHaveAttribute("title", stored);
  });

  test("list rows show each item's name as text with data-testid=item, in GET /api/items order", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const run = runToken();
    const first = await createItem(page.request, `Order one ${run}`);
    const second = await createItem(page.request, `Order two ${run}`);
    const items = new ItemsPage(page);
    const loaded = await items.goto();

    // The page's own GET /api/items response is the list it must show, ordered by id.
    const ids = loaded.map((i) => i.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(ids.indexOf(second.id)).toBeGreaterThan(ids.indexOf(first.id));

    await expect(items.rows()).toHaveText(loaded.map((i) => i.name));
    const testids = await items.list().getByRole("listitem").evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
    expect(testids).toEqual(loaded.map(() => "item"));
  });
});
