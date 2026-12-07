// User journey: sign in, add an item with a long name, and hover over it to read the full name.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, uiLogin, uniqueSuffix } from "../support/items-page";

test("sign in, add a long-named item and read its full name on hover", async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiLogin();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const name = `Walk long item ${uniqueSuffix()} ` + "z".repeat(200) + " END";

  await test.step("1. open Home and click Login", async () => {
    await page.goto(`${baseUrl}/`);
    await items.navLogin.click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(login.signIn).toBeVisible();
  });

  await test.step("2. sign in", async () => {
    await login.signInAs(username, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add an item with a long name", async () => {
    await expect(items.itemNamed(name)).toHaveCount(0);
    await items.newItem.fill(name);
    await items.addItem.click();
    await expect(items.itemNamed(name)).toHaveCount(1);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.itemNamed(name)).toHaveText(name);
  });

  await test.step("4. hover over the new item", async () => {
    const li = items.itemNamed(name);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
    await expect.soft(items.itemTitled(name)).toHaveCount(1);
  });

  await test.step("5. reload the Items page", async () => {
    await page.reload();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    const li = items.itemNamed(name);
    await expect(li).toHaveCount(1);
    await expect.soft(li).toHaveText(name);
    await expect.soft(li).toHaveAttribute("title", name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    const rows = await items.titlesAndTexts();
    expect.soft(rows.filter(([title, text]) => title !== text)).toEqual([]);
  });
});
