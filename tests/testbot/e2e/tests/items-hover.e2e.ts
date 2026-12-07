// Journey: sign in, add an item and hover over it to read its full name.
// Drafted with the Skyramp walk helper, then fitted to this package's page objects.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage } from "../pages/items-page";
import { LoginPage } from "../pages/login-page";
import { baseUrl, uiLogin, uniqueSuffix } from "../support/items-api";

test("sign in, add a long item and read its full name on hover, before and after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = uiLogin();
  const name = `Journey hover ${uniqueSuffix()} `.padEnd(120, "y");
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto(baseUrl);
    await login.signInAs(username, password);
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await items.expectSignedInAs(username);
  });

  await test.step("2. add an item padded with spaces through the New item form", async () => {
    await items.newItem.fill(`  ${name}  `);
    const responsePromise = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST");
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    await expect.soft(items.row(name)).toHaveAttribute("title", name);
    await expect.configure({ soft: true }).poll(() => items.lastTitleAndText()).toEqual({ title: name, text: name });
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. reload and read every item's hover text", async () => {
    await page.reload();
    await expect(items.row(name)).toBeVisible();
    await items.expectSignedInAs(username);
    await expect.soft(items.row(name)).toHaveAttribute("title", name);
    await expect.configure({ soft: true }).poll(() => items.lastTitleAndText()).toEqual({ title: name, text: name });
    const rendered = await items.titlesAndTexts();
    expect.soft(rendered.filter((r) => r.title !== r.text)).toEqual([]);
    expect.soft(rendered.length).toBeGreaterThan(0);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
