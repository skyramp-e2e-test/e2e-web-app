// Journey: sign in, add an item, and hover it to read its full name.
// Drafted with the Skyramp walk helper, then fitted to the ItemsPage page object.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, expectListMatchesApi, uniqueTag } from "../pages/items-page";

test("sign in, add an item, and hover it to read its full name", async ({ page, request }) => {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const name = `Journey item ${uniqueTag()} with a fairly long descriptive name`;
  const items = new ItemsPage(page);
  let before = 0;
  let listBeforeReload: string[] = [];

  await test.step("1. sign in on /login", async () => {
    await items.page.goto(`${baseUrl}/login`);
    await items.page.getByLabel("Email").fill(username);
    await items.page.getByLabel("Password").fill(password);
    const listLoaded = items.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await items.page.getByRole("button", { name: "Sign in" }).click();
    await listLoaded;
    await expect(items.page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    before = (await items.entries()).length;
  });

  await test.step("2. add an item through the New item form", async () => {
    const body = await items.addItem(name);
    checkRequestPayload(body, { name });
    await expect(items.item(name)).toHaveCount(1);
    const after = await items.entries();
    expect.soft(after.findIndex((e) => e.text === name)).toBeGreaterThanOrEqual(before);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("3. hover the new item and read its tooltip", async () => {
    await items.item(name).hover();
    await expect.soft(items.item(name)).toHaveAttribute("title", name);
    const entries = await items.entries();
    expect.soft(entries.filter((e) => e.title !== e.text)).toEqual([]);
    listBeforeReload = entries.map((e) => e.text);
  });

  await test.step("4. reload and hover the item again", async () => {
    await items.reload();
    await expect(items.item(name)).toHaveCount(1);
    await items.item(name).hover();
    await expect(items.item(name)).toHaveText(name);
    await expect(items.item(name)).toHaveAttribute("title", name);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    const reloaded = (await items.entries()).map((e) => e.text);
    expect(reloaded.slice(0, listBeforeReload.length)).toEqual(listBeforeReload);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
    await expectListMatchesApi(items, request);
  });
});
