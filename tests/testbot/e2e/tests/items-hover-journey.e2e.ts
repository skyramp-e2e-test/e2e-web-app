// Journey: sign in, add an item on /items, hover it to see its full name, and find it unchanged after a reload.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl, uniqueItemName } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item and hover it to see its full name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);
  const email = process.env.SKYRAMP_UI_USERNAME!;
  const password = process.env.SKYRAMP_UI_PASSWORD!;
  const marker = uniqueItemName("journey");
  const name = "A long item name to see whole on hover ".padEnd(140 - marker.length - 1, "-") + ` ${marker}`;
  const items = new ItemsPage(page);
  let before: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    await page.goto(`${appUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.getByRole("button", { name: "Sign in" }).click();
    await listLoaded;
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toContainText(`Signed in as ${email}`);
    before = (await items.renderedItems()).map((r) => r.text);
  });

  await test.step("2. add a long item name through the form", async () => {
    expect(name).toHaveLength(140);
    const reloaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await items.addItem(name);
    await reloaded;
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft.poll(async () => (await items.renderedItems()).map((r) => r.text).pop()).toBe(name);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("3. hover the new item and read its tooltip", async () => {
    await items.item(name).hover();
    await expect.soft(items.item(name)).toHaveAttribute("title", name);
  });

  await test.step("4. reload /items and find the item unchanged", async () => {
    await items.goto();
    await expect.soft(items.userStatus).toContainText(`Signed in as ${email}`);
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue("");
    // Other test files may add items meanwhile, so the new item is found by its name after a reload.
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.item(name)).toHaveAttribute("title", name);
    const rendered = await items.renderedItems();
    const texts = rendered.map((r) => r.text);
    // Every item that was there before is still listed, and the new one comes after all of them.
    expect.soft(texts.slice(0, before.length)).toEqual(before);
    expect.soft(texts.indexOf(name)).toBeGreaterThanOrEqual(before.length);
    // Every list entry's title equals its visible name.
    expect.soft(rendered.map((r) => r.title)).toEqual(texts);
  });
});
