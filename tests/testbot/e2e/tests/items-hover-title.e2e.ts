// Journey: sign in, add an item and hover it to read its full name.
// Drafted from a Skyramp walk of /login and the add-item form, then fitted to this package.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uniqueName } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user adds an item and hovers it to read its full name", async ({ page }) => {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  page = newSkyrampPlaywrightPage(page);
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const signedIn = `Signed in as ${username.trim().toLowerCase()}`;
  const base = uniqueName("Journey hover");
  const name = base + " " + "x".repeat(120 - base.length - 1);
  expect(name).toHaveLength(120);

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    await login.email.fill(username);
    await login.password.fill(password);
    await login.signIn.click();
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(signedIn);
  });

  await test.step("2. add a long item through the New item form", async () => {
    await items.newItemInput.fill(name);
    const posted = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
    await items.addItemButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.item(name)).toHaveCount(1);
    const texts = (await items.textsAndTitles()).map(([text]) => text);
    expect.soft(texts[texts.length - 1]).toBe(name);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("3. hover the new item and read its tooltip", async () => {
    const entry = items.item(name);
    await entry.hover();
    await expect.soft(entry).toHaveAttribute("title", name);
  });

  await test.step("4. reload, hover again and check every item's tooltip", async () => {
    const loaded = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await page.reload();
    const apiItems = (await (await loaded).json()) as { id: number; name: string }[];
    const entry = items.item(name);
    await expect.soft(entry).toHaveCount(1);
    await entry.hover();
    await expect.soft(entry).toHaveText(name);
    await expect.soft(entry).toHaveAttribute("title", name);
    await expect.soft(items.userStatus).toHaveText(signedIn);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.items).toHaveCount(apiItems.length);
    const rows = await items.textsAndTitles();
    expect.soft(rows.map(([text]) => text)).toEqual(apiItems.map((i) => i.name));
    expect.soft(rows.filter(([text, title]) => title !== text)).toEqual([]);
    const names = apiItems.map((i) => i.name);
    expect.soft(names.indexOf(name)).toBeGreaterThanOrEqual(0);
  });
});
