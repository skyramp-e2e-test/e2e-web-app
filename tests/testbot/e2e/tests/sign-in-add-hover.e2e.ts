// Journey: sign in, add an item with a long name, and hover it to read its full name.
// Drafted with the Skyramp walk helper, then fitted to the LoginPage / ItemsPage page objects.
// The app has no endpoint that deletes items, so the uniquely named item this test adds stays in the app.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uniqueId } from "../support/items-page";

test("sign in, add an item and hover it to read its full name", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");

  // 82 characters, unique to this run.
  const name = `Journey hover ${uniqueId()} `.padEnd(82, "n");
  const loginPage = new LoginPage(page);
  const itemsPage = new ItemsPage(page);
  let before: { text: string; title: string | null }[] = [];

  await test.step("1. sign in on /login", async () => {
    await loginPage.goto();
    const itemsLoaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET"
    );
    await loginPage.signInAs(username, password);
    await itemsLoaded;
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(itemsPage.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. every listed item shows its name and has the same name as its title", async () => {
    before = await itemsPage.readItems();
    for (const item of before) expect.soft(item.title).toBe(item.text);
  });

  await test.step("3. add an item with a long name", async () => {
    const response = await itemsPage.addItem(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect(itemsPage.items).toHaveCount(before.length + 1);
    await expect.soft(itemsPage.item(name)).toHaveText(name);
    expect.soft((await itemsPage.readItems()).map((i) => i.text).indexOf(name)).toBe(before.length);
    await expect.soft(itemsPage.newItemInput).toHaveValue("");
    await expect.soft(itemsPage.itemError).toBeHidden();
  });

  await test.step("4. hover the new item: its title is the full name", async () => {
    const added = itemsPage.item(name);
    await added.hover();
    await expect.soft(added).toHaveAttribute("title", name);
    expect.soft((await added.getAttribute("title"))?.length).toBe(82);
  });

  await test.step("5. reload /items: the new item is still last with the same text and title", async () => {
    await itemsPage.goto();
    await expect(itemsPage.items).toHaveCount(before.length + 1);
    const after = await itemsPage.readItems();
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after[before.length]).toEqual({ text: name, title: name });
    for (const item of after) expect(item.title).toBe(item.text);
    await expect(itemsPage.userStatus).toHaveText(`Signed in as ${username}`);
    await expect(itemsPage.newItemInput).toHaveValue("");
    await expect(itemsPage.itemError).toBeHidden();
  });
});
