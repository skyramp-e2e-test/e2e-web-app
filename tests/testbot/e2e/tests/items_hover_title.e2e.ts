// Items page: each item in the list shows its full name on hover (its title attribute).
// Native tooltips are not drawn by headless Chromium, so each test hovers the row and asserts its title attribute.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { createItem, listItems } from "../support/items-api";
import { ItemsPage } from "../pages/items-page";
import { LoginPage } from "../pages/login-page";

const pageTimeout = 15000;
const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

test.describe("Items page hover title", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test("items that exist when the page loads show their full name on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const ts = unique();
    const alpha = await createItem(request, `Alpha item ${ts}`);
    const beta = await createItem(request, `Beta item ${ts}`);
    const stored = await listItems(request);
    expect(stored.find((i) => i.id === alpha.id)?.name).toBe(`Alpha item ${ts}`);
    expect(stored.find((i) => i.id === beta.id)?.name).toBe(`Beta item ${ts}`);

    const items = new ItemsPage(page);
    await items.goto();
    for (const name of [`Alpha item ${ts}`, `Beta item ${ts}`]) {
      const row = items.row(name);
      await expect(row).toHaveCount(1);
      await row.hover();
      await expect(row).toHaveAttribute("title", name);
      await expect(row).toHaveJSProperty("textContent", name);
    }
    const pairs = await items.rowTextsAndTitles();
    for (const [text, title] of pairs) {
      expect.soft(title, `title of the row "${text}"`).toBe(text);
    }
  });

  test("an item added through the form shows its full name on hover without and after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Quarterly budget review for the platform team ${unique()}`;
    const login = new LoginPage(page);
    const items = new ItemsPage(page);
    await login.goto();
    const user = await login.signIn();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus()).toHaveText(`Signed in as ${user}`);

    await items.newItemInput().fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addItemButton().click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    const row = items.row(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    await expect(row).toHaveJSProperty("textContent", name);

    await items.goto();
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    await expect(row).toHaveJSProperty("textContent", name);
  });

  test("a 304-character name is shown in full on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = "L".repeat(300) + " end";
    const created = await createItem(request, name);
    expect(created.name).toBe(name);

    const items = new ItemsPage(page);
    await items.goto();
    // Same-named items may exist from earlier runs: every row with exactly this name is checked, one per stored item.
    const sameNamed = (await listItems(request)).filter((i) => i.name === name);
    expect(sameNamed.map((i) => i.id)).toContain(created.id);
    const rows = items.rows().filter({ hasText: new RegExp(`^${name}$`) });
    await expect(rows).toHaveCount(sameNamed.length);
    for (const row of await rows.all()) {
      await row.hover();
      await expect(row).toHaveAttribute("title", name);
    }
    const titles = await rows.evaluateAll((lis) => lis.map((li) => li.getAttribute("title")));
    expect(titles).toEqual(sameNamed.map(() => name));
    expect(titles.map((t) => t?.length)).toEqual(sameNamed.map(() => 304));
  });

  test("a name with markup and quotes is shown on hover literally", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Bold</b> & "q" 's ${unique()}`;
    const created = await createItem(request, name);
    expect(created.name).toBe(name);

    const items = new ItemsPage(page);
    await items.goto();
    const row = items.row(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    await expect(row).toHaveJSProperty("textContent", name);
    // No element (such as a <b>) is created inside the row: its only content is the text.
    await expect(row).toHaveJSProperty("childElementCount", 0);
  });

  test("a name the server trims shows the trimmed name on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const trimmed = `padded name ${unique()}`;
    const login = new LoginPage(page);
    const items = new ItemsPage(page);
    await login.goto();
    await login.signIn();
    await expect(page).toHaveURL(/\/items$/);

    await items.newItemInput().fill(`  ${trimmed}  `);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addItemButton().click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${trimmed}  ` });
    expect(response.status()).toBe(201);

    const row = items.row(trimmed);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", trimmed);
    await expect(row).toHaveJSProperty("textContent", trimmed);
    const stored = (await listItems(request)).filter((i) => i.name.includes(trimmed));
    expect(stored.map((i) => i.name)).toEqual([trimmed]);
    expect(await row.getAttribute("title")).toBe(stored[0].name);
  });

  test("every row's title equals its visible text and the item's name, in id order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const ts = unique();
    const names = [`Row one ${ts}`, `Row two ${ts}`, `Row three ${ts}`];
    const created = [];
    for (const n of names) created.push(await createItem(request, n));

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.row(names[2])).toHaveCount(1);
    const pairs = await items.rowTextsAndTitles();
    const stored = await listItems(request);
    // Other tests may add items while this one runs, so GET may return more than the page loaded;
    // the page must show GET's list up to the point it loaded, in id order, one row per item.
    const lastIndex = stored.findIndex((i) => i.id === created[2].id);
    expect(pairs.length).toBeGreaterThanOrEqual(lastIndex + 1);
    const expected = stored.slice(0, pairs.length).map((i) => i.name);
    expect(pairs.map(([text]) => text)).toEqual(expected);
    expect(pairs.map(([, title]) => title)).toEqual(expected);
    for (const c of created) {
      const i = stored.findIndex((s) => s.id === c.id);
      expect(pairs[i]).toEqual([c.name, c.name]);
    }
  });
});
