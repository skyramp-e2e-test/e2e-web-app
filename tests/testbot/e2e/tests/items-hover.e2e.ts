// Journey: sign in, add an item with a long name, and hover it to read its full name.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, credentials, listItemsViaApi, uniqueTag } from "../pages/items-page";

test("sign in, add an item with a long name, and hover it to read its full name", async ({ page, request }) => {
  test.setTimeout(90_000);
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = credentials();
  const prefix = `Long-name-${uniqueTag()}-`;
  const name = prefix + "x".repeat(300 - prefix.length);
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add an item with a 300-character name", async () => {
    await page.evaluate(() => ((window as unknown as { noReload: boolean }).noReload = true));
    const response = await items.addItem(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    // Order is what this checks: the new item appears last.
    await expect.soft(items.item(name)).toHaveJSProperty("textContent", name);
    expect.soft((await items.listedItems()).at(-1)?.text).toBe(name);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    expect.soft(await page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);
  });

  await test.step("3. hover the new item: its tooltip is the full name", async () => {
    const added = items.item(name);
    await added.hover();
    await expect.soft(added).toHaveAttribute("title", name);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
    expect.soft(await added.getAttribute("title")).toHaveLength(300);
  });

  await test.step("4. reload /items and hover the item again", async () => {
    await expect(async () => {
      await items.goto();
      await expect(items.item(name)).toHaveCount(1);
      await items.item(name).hover();
      const api = (await listItemsViaApi(request)).map((i) => i.name);
      const listed = await items.listedItems();
      expect(listed.map((l) => l.text)).toEqual(api);
      expect(listed.map((l) => l.title)).toEqual(api);
      expect(listed.map((l) => l.children)).toEqual(api.map(() => 0));
      expect(await items.items.count()).toBe(api.length);
    }).toPass({ timeout: 20_000 });
    const item = items.item(name);
    await expect.soft(item).toHaveAttribute("title", name);
    await expect.soft(item).toHaveJSProperty("textContent", name);
    // Order is what this checks: the new item is still listed last.
    expect.soft((await items.listedItems()).at(-1)).toEqual(expect.objectContaining({ text: name, title: name }));
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
