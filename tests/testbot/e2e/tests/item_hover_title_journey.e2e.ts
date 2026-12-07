// Journey: sign in, add an item and hover it to read its full name.
// Native tooltips are not drawn by headless Chromium, so the test hovers the row and asserts its title attribute.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { listItems } from "../support/items-api";
import { ItemsPage } from "../pages/items-page";
import { LoginPage } from "../pages/login-page";

test("signs in, adds an item and reads its full name on hover", async ({ page, request }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const name = `Quarterly budget review for the platform team ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const row = items.row(name);
  let user = "";

  // The page must show GET /api/items in id order, one row each, and the new item at its own id's position
  // (the last row, unless another test added an item since); every title equals its row's text.
  const checkList = async () => {
    await expect.soft(row).toHaveCount(1);
    const pairs = await items.rowTextsAndTitles();
    const stored = await listItems(request);
    const index = stored.findIndex((i) => i.name === name);
    expect.soft(index).toBeGreaterThanOrEqual(0);
    expect.soft(pairs.map(([text]) => text)).toEqual(stored.slice(0, pairs.length).map((i) => i.name));
    expect.soft(pairs.map(([, title]) => title)).toEqual(pairs.map(([text]) => text));
    expect.soft(pairs[index]).toEqual([name, name]);
  };

  await test.step("1. sign in at /login", async () => {
    await login.goto();
    user = await login.signIn();
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${user}`);
  });

  await test.step("2. add the item through the New item form", async () => {
    await items.newItemInput().fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addItemButton().click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.newItemInput()).toHaveValue("");
    await expect.soft(items.itemError()).toBeHidden();
    await checkList();
  });

  await test.step("3. hover the new item and read its full name", async () => {
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", name);
    await expect.soft(row).toHaveJSProperty("textContent", name);
  });

  await test.step("4. reload the Items page", async () => {
    await items.goto();
    await expect.soft(row).toHaveCount(1);
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", name);
    await expect.soft(row).toHaveJSProperty("textContent", name);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${user}`);
    await expect.soft(items.newItemInput()).toHaveValue("");
    await expect.soft(items.itemError()).toBeHidden();
    await checkList();
  });
});
