// Journey: sign in, add an item with a long name, and hover it to see its full name, before and after a reload.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, apiItems, credentials, expectRowTitlesMatchApi, skyrampPage, uniqueSuffix } from "./items-page";

test("sign in, add an item and hover it to see its full name", async ({ page, request }) => {
  page = skyrampPage(page);
  page.setDefaultTimeout(15000);
  const { email, password } = credentials();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const prefix = `Journey item ${uniqueSuffix()} `;
  const name = prefix + "y".repeat(300 - prefix.length);
  let createdId = -1;

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add an item with a 300-character name", async () => {
    expect(name).toHaveLength(300);
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    const created = await response.json();
    createdId = created.id;
    expect.soft(created.name).toBe(name);
    await expect.soft(items.item(name)).toHaveCount(1);
    const api = await apiItems(request);
    const rowTexts = await items.items.allTextContents();
    expect.soft(rowTexts.indexOf(name)).toBe(api.findIndex((i) => i.id === createdId));
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new item: its tooltip is the whole name", async () => {
    const byTitle = page.getByTitle(name, { exact: true });
    await byTitle.hover();
    await expect.soft(byTitle).toBeVisible();
    await expect.soft(items.item(name)).toHaveAttribute("title", name);
    await expect.soft(items.newItem).toHaveValue("");
  });

  await test.step("4. reload and hover it again: text and tooltip still the whole name, every tooltip its own text", async () => {
    await items.goto();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    const row = items.item(name);
    await expect.soft(row).toHaveCount(1);
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", name);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
    const api = await apiItems(request);
    const rowTexts = await items.items.allTextContents();
    expect.soft(rowTexts.indexOf(name)).toBe(api.findIndex((i) => i.id === createdId));
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expectRowTitlesMatchApi(items, request);
  });
});
