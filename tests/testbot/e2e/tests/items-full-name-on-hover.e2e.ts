// Journey: sign in, add items and read each one's full name by hovering it.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uniqueTag } from "../pages/items-page";

test("signed-in user adds items and reads each one's full name on hover, before and after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const username = process.env.SKYRAMP_UI_USERNAME as string;
  const password = process.env.SKYRAMP_UI_PASSWORD as string;
  const tag = uniqueTag("hover-journey");
  const longName = `${"A very long shopping list entry ".repeat(10)}${tag}`;
  const shortName = `Pens & "markers" <blue> ${tag}`;
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  let countBeforeAdd = 0;

  await test.step("1. sign in and land on the Items page", async () => {
    await login.goto();
    await login.email.fill(username);
    await login.password.fill(password);
    const listLoaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await login.submit.click();
    await expect(page).toHaveURL(/\/items$/);
    await listLoaded;
    await expect(items.userStatus).toHaveText(`Signed in as ${username.toLowerCase()}`);
    countBeforeAdd = await items.items.count();
  });

  await test.step("2. add an item with a name of more than 300 characters", async () => {
    expect(longName.length).toBeGreaterThan(300);
    const response = await items.addItem(longName);
    checkRequestPayload(response.request().postDataJSON(), { name: longName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.list.getByText(longName, { exact: true })).toHaveCount(1);
    const titles = await items.titles();
    expect.soft(titles.indexOf(longName)).toBeGreaterThanOrEqual(countBeforeAdd);
  });

  await test.step("3. hover the new item to read its full name", async () => {
    const li = items.itemWithTitle(longName);
    await expect.soft(li).toHaveCount(1);
    if ((await li.count()) === 1) await li.hover();
    await expect.soft(li).toHaveText(longName);
    expect.soft(await items.list.getByText(longName, { exact: true }).getAttribute("title")).toBe(longName);
  });

  await test.step("4. add a second item with special characters and hover it", async () => {
    const response = await items.addItem(shortName);
    checkRequestPayload(response.request().postDataJSON(), { name: shortName });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    const li = items.itemWithTitle(shortName);
    await expect.soft(li).toHaveCount(1);
    if ((await li.count()) === 1) await li.hover();
    await expect.soft(li).toHaveText(shortName);
    expect.soft(await items.list.getByText(shortName, { exact: true }).getAttribute("title")).toBe(shortName);
    const texts = (await items.titlesAndTexts()).map((i) => i.text);
    expect.soft(texts.indexOf(shortName)).toBeGreaterThan(texts.indexOf(longName));
  });

  await test.step("5. reload and hover both items again", async () => {
    await items.goto();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username.toLowerCase()}`);
    for (const name of [longName, shortName]) {
      const li = items.itemWithTitle(name);
      await expect.soft(li).toHaveCount(1);
      await expect.soft(li).toHaveText(name);
      expect.soft(await items.list.getByText(name, { exact: true }).getAttribute("title")).toBe(name);
    }
    const all = await items.titlesAndTexts();
    const texts = all.map((i) => i.text);
    expect.soft(texts.indexOf(longName)).toBeGreaterThanOrEqual(countBeforeAdd);
    expect.soft(texts.indexOf(shortName)).toBeGreaterThan(texts.indexOf(longName));
    for (const { title, text } of all) expect.soft(title).toBe(text);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });
});
