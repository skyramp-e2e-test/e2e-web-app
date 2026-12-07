// Journey: sign in, add an item with a long name and see its full name on hover.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, listItems, runId } from "../support/items-page";

test("signed-in user adds a long-named item and sees its full name on hover", async ({ page, request }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME as string;
  const password = process.env.SKYRAMP_UI_PASSWORD as string;
  const name = `Journey ${runId()} `.padEnd(300, "x");
  expect(name).toHaveLength(300);
  const items = new ItemsPage(page);

  await test.step("1. sign in on /login", async () => {
    const login = new LoginPage(page);
    await login.goto();
    await login.email.fill(email);
    await login.password.fill(password);
    await login.signIn.click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add a 300-character item with surrounding spaces", async () => {
    await items.newItem.fill(`  ${name}  `);
    const responsePromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/items") && res.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    expect.soft(response.status()).toBe(201);
    await expect.soft(items.entry(name)).toHaveText(name);
    await expect.configure({ soft: true }).poll(() => items.lastEntry()).toEqual({ title: name, text: name });
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new entry and see its whole name as the tooltip", async () => {
    const entry = items.entry(name);
    await entry.hover();
    await expect.soft(entry).toHaveAttribute("title", name);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
  });

  await test.step("4. reload /items and see the same list, tooltip and sign-in", async () => {
    await page.reload();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.entry(name)).toHaveCount(1);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
    await expect.soft(page.getByTitle(name, { exact: true })).toHaveText(name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    // Every stored item is listed once, in id order, its text and tooltip both its name; the new one included.
    await expect(async () => {
      await page.reload();
      const stored = await listItems(request);
      expect(stored.filter((i) => i.name === name)).toHaveLength(1);
      const shown = await items.readEntries();
      expect(shown).toEqual(stored.map((item) => ({ title: item.name, text: item.name })));
    }).toPass({ timeout: 20000 });
  });
});
