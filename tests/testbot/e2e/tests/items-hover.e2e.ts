// Journey: sign in, add an item with a long name, and hover it to see its full name.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, listItems, uiUrl, uniqueToken } from "../support/items";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item, and hover it to see its full name", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: the journey signs in with them");
  const name = `${uniqueToken("Journey")} a long item name that keeps going on and on so it is well over one hundred characters`;
  expect(name.length).toBeGreaterThan(100);
  const items = new ItemsPage(page);
  let before: string[] = [];

  await test.step("1. sign in on /login", async () => {
    await page.goto(`${uiUrl()}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    const listed = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.getByRole("button", { name: "Sign in" }).click();
    await listed;
    await expect.soft(page).toHaveURL(`${uiUrl()}/items`);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect(items.list).toBeVisible();
    before = (await items.entries()).map((e) => e.text);
  });

  await test.step("2. add a long-named item", async () => {
    await items.newItemInput.fill(name);
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new item", async () => {
    const li = items.item(name);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
  });

  await test.step("4. reload and hover again", async () => {
    await items.goto();
    const li = items.item(name);
    await li.hover();
    await expect.soft(li).toHaveText(name);
    await expect.soft(li).toHaveAttribute("title", name);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue("");
    const entries = await items.entries();
    const texts = entries.map((e) => e.text);
    const at = texts.indexOf(name);
    // The new item comes after everything listed before the add (tests running alongside may add items too).
    expect.soft(at).toBeGreaterThanOrEqual(before.length);
    expect.soft(texts.slice(0, before.length)).toEqual(before);
    const api = (await listItems(request)).slice(0, entries.length).map((i) => i.name);
    expect.soft(texts).toEqual(api);
    expect.soft(api.filter((n) => n !== name)).toEqual(texts.filter((t) => t !== name));
    for (const [i, e] of entries.entries()) expect.soft(e.title, `entry ${i} tooltip`).toBe(e.text);
  });
});
