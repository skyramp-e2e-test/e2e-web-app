import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, appUrl, countText, uniqueItemName, type Item } from "../pages/items-page";

// Drafted from a Skyramp walk of this journey. The item it adds is named tb-item-count-*;
// the app has no delete API, so .skyramp/cleanup/delete-item-count-items.sh removes it.

test("sign in, see how many items there are, and add one", async ({ page }) => {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const items = new ItemsPage(page);
  const name = uniqueItemName("journey");
  let before: Item[] = [];
  let after: Item[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    const load = items.nextItemsLoad();
    await items.page.goto(`${appUrl()}/login`);
    await items.page.getByLabel("Email").fill(username);
    await items.page.getByLabel("Password").fill(password);
    await items.page.getByRole("button", { name: "Sign in" }).click();
    await expect(items.page).toHaveURL(`${appUrl()}/items`);
    before = (await (await load).json()) as Item[];
  });

  await test.step("2. see who is signed in, the count and the list", async () => {
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.count).toHaveText(countText(before.length));
    await expect.soft(items.items).toHaveText(before.map((i) => i.name));
  });

  await test.step("3. add a new item through the form", async () => {
    const reload = items.nextItemsLoad();
    const post = await items.add(name);
    checkRequestPayload(post.request().postDataJSON(), { name });
    after = (await (await reload).json()) as Item[];
    expect.soft(after.slice(0, before.length).map((i) => i.name)).toEqual(before.map((i) => i.name));
    expect.soft(after.length).toBeGreaterThanOrEqual(before.length + 1);
    await expect.soft(items.count).toHaveText(countText(after.length));
    await expect.soft(items.items).toHaveText(after.map((i) => i.name));
    expect.soft(after.map((i) => i.name).at(-1)).toBe(name);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. reload /items and see the same", async () => {
    const reloaded = await items.open();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.count).toHaveText(countText(reloaded.length));
    await expect.soft(items.items).toHaveText(reloaded.map((i) => i.name));
    expect.soft(reloaded.slice(0, after.length).map((i) => i.name)).toEqual(after.map((i) => i.name));
    await expect.soft(items.items.filter({ hasText: name })).toHaveCount(1);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
