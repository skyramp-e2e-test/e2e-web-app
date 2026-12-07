// Journey: sign in, add an item and see its full name when hovering it.
import { checkRequestPayload, expect, newSkyrampPlaywrightPage, test } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, appUrl, listItems, uiLogin } from "../support/items-pages";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item and see its full name when hovering it", async ({ page, request }) => {
  test.setTimeout(60_000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiLogin();
  const items = new ItemsPage(page);
  const prefix = `Hover journey ${Date.now()}-${Math.random().toString(36).slice(2, 8)} `;
  const name = prefix + "n".repeat(110 - prefix.length);
  let before = 0;

  await test.step("1. open home and click Login", async () => {
    await page.goto(`${appUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  let listLoaded: Promise<unknown> = Promise.resolve();
  await test.step("2. sign in", async () => {
    listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await new LoginPage(page).signInAs(username, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add a long item through the form", async () => {
    await listLoaded;
    before = await items.rows.count();
    await items.newItem.fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    // Other tests may add items at the same time, so the list grows by at least this one row.
    await expect.poll(() => items.rows.count()).toBeGreaterThanOrEqual(before + 1);
    await expect.soft(items.row(name)).toHaveCount(1);
    expect.soft(await items.row(name).evaluate((e) => e.textContent)).toBe(name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. hover the new item", async () => {
    const row = items.row(name);
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", name);
  });

  await test.step("5. reload the Items page", async () => {
    await page.reload();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    const row = items.row(name);
    await expect.soft(row).toHaveCount(1);
    await expect.soft(row).toHaveAttribute("title", name);
    expect.soft(await row.evaluate((e) => e.textContent)).toBe(name);
    // In id order: the new row sits where its id puts it, after every row that existed before the add.
    const api = await listItems(request);
    const index = api.findIndex((i) => i.name === name);
    expect.soft(index).toBeGreaterThanOrEqual(before);
    const rows = await items.rowsTextAndTitle();
    expect.soft(rows[index]?.text).toBe(name);
    expect.soft(rows.filter((r) => r.title !== r.text)).toEqual([]);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
