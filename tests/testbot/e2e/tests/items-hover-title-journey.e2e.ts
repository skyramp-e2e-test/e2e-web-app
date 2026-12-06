// Journey: sign in, add an item with a long name and see its full name on hover.
// Drafted from the Skyramp walk add_item_title.spec.ts, then fitted to the page object.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, createItem, runToken, uiCredentials, type Item } from "../pages/items-page";

test("sign in, add an item with a long name and see its full name on hover", async ({ page }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(15_000);
  page = newSkyrampPlaywrightPage(page);
  const run = runToken();
  const prefix = `Journey long ${run} `;
  const longName = prefix + "J".repeat(316 - prefix.length);
  // An item already in the list before the journey starts, so step 2 has rows to hover.
  await createItem(page.request, `Journey existing ${run}`);

  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const { email, password } = uiCredentials();
  let earlier: Array<[string, string | null]> = [];
  let loaded: Item[] = [];

  await test.step("1. sign in on /login", async () => {
    await login.goto();
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email}`);
    loaded = (await (await page.request.get(`${baseUrl}/api/items`)).json()) as Item[];
    await expect(items.rows()).not.toHaveCount(0);
  });

  await test.step("2. hover each item already in the list", async () => {
    earlier = await items.rowTextsAndTitles();
    // Each row's hover title is its own name; rows follow GET /api/items (id order).
    const shown = earlier.map(([text]) => text);
    const api = loaded.map((i) => i.name).filter((n) => shown.includes(n));
    expect.soft(earlier.map(([, title]) => title)).toEqual(shown);
    expect.soft(shown.slice(0, api.length)).toEqual(api);
    expect.soft(shown).toContain(`Journey existing ${run}`);
  });

  let created: Item | undefined;
  await test.step("3. add an item with a name over 300 characters", async () => {
    const result = await items.add(longName);
    created = result.created;
    expect.soft(created.name).toBe(longName);
    await expect.soft(items.row(longName)).toHaveCount(1);
    // The new row comes after every row that was there before (the list is in id order).
    const texts = await items.rows().allTextContents();
    expect.soft(texts.indexOf(longName)).toBeGreaterThanOrEqual(earlier.length);
    await expect.soft(items.newItem()).toHaveValue("");
    await expect.soft(items.error()).toBeHidden();
    expect.soft(await items.rows().count()).toBeGreaterThanOrEqual(earlier.length + 1);
  });

  await test.step("4. hover the new item", async () => {
    const row = items.row(longName);
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", longName);
    expect.soft((await row.getAttribute("title"))?.length).toBe(316);
  });

  await test.step("5. reload and hover the new item again", async () => {
    const after = await items.reload();
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.error()).toBeHidden();
    await expect.soft(items.newItem()).toHaveValue("");
    await expect.soft(items.row(longName)).toHaveAttribute("title", longName);
    // Hovers every row, the new item included: the journey's last action.
    const rows = await items.rowTextsAndTitles();
    // Every earlier row is still there, in the same order, with its own text and title.
    expect.soft(rows.slice(0, earlier.length)).toEqual(earlier);
    // The new item comes after every earlier row, with its full name as text and title.
    const idx = rows.findIndex(([text]) => text === longName);
    expect.soft(idx).toBeGreaterThanOrEqual(earlier.length);
    expect.soft(rows[idx]).toEqual([longName, longName]);
    expect.soft(after.map((i) => [i.name, i.name])).toEqual(rows);
  });
});
