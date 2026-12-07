// Journey: sign in, add an item with a long name and hover it to read its full name.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, listItems, uniqueName } from "../support/items-page";
import { LoginPage } from "../support/login-page";

test("sign in, add an item and hover it to read its full name", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const prefix = `${uniqueName("journey")}-`;
  const name = prefix + "y".repeat(220 - prefix.length);

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    await login.email.fill(username);
    await login.password.fill(password);
    await login.signIn.click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. add an item with a long name through the form", async () => {
    await items.newItemInput.fill(name);
    const postPromise = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/items"));
    await items.addItemButton.click();
    checkRequestPayload((await postPromise).postDataJSON(), { name });
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.item(name)).toHaveCount(1);
    // The new item is the last entry of the list.
    await expect.configure({ soft: true }).poll(async () => (await items.textAndTitles()).at(-1)?.[0]).toBe(name);
  });

  await test.step("3. hover the new item: its tooltip is the full name", async () => {
    const li = items.item(name);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
  });

  await test.step("4. reload and hover again: every item's text and tooltip match the API, in order", async () => {
    await items.goto();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect(async () => {
      await items.goto();
      await expect(items.item(name)).toHaveCount(1);
      const shown = await items.textAndTitles();
      const names = (await listItems(request)).map((i) => i.name);
      expect(shown).toEqual(names.map((n) => [n, n]));
    }).toPass({ timeout: 20_000 });
  });
});
