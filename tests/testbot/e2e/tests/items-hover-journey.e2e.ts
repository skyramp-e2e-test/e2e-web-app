// User journey: sign in, add an item and hover it to see its full name.
// The item is made with a unique name; the app has no endpoint that deletes an item, so it stays.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uniqueSuffix } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user adds an item and sees its full name on hover, also after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  const name = `Hover walk item with a rather long descriptive name ${uniqueSuffix()}`;
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const row = items.row(name);
  let countBeforeReload = 0;

  await test.step("1. sign in and land on /items", async () => {
    await login.goto();
    await login.email.fill(username);
    await login.password.fill(password);
    await login.signIn.click();
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. add an item whose name has spaces around it", async () => {
    const response = await items.add(`  ${name}  `);
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    await expect(row).toHaveCount(1);
    await expect.soft(row).toHaveText(name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new item and read its tooltip", async () => {
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", name);
    const rows = await items.titlesAndTexts();
    for (const { title, text } of rows) expect.soft(title).toBe(text);
    countBeforeReload = rows.length;
  });

  await test.step("4. reload /items and hover the item again", async () => {
    await items.goto();
    await expect(items.list).toContainText(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect.soft(row).toHaveText(name);
    await expect.soft(row).toHaveAttribute("title", name);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    // Other tests may add items at the same time, so the list holds at least what it held before the reload.
    expect.soft(await items.rows.count()).toBeGreaterThanOrEqual(countBeforeReload);
    const rows = await items.titlesAndTexts();
    for (const { title, text } of rows) expect.soft(title).toBe(text);
  });
});
