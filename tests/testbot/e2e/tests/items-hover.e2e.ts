// Journey: sign in, add items and hover them to read their full names.
// The app has no API to delete items, so the items this test adds stay; each name carries a
// "tb-hover-" run id so .skyramp/cleanup/delete-hover-items.sh can remove them afterwards.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { LoginPage } from "../pages/login-page";
import { ItemsPage } from "../pages/items-page";
import { runId } from "../support/items-api";

function credential(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: this test signs in with it`);
  return value;
}

test("sign in, add items and hover them to read their full names", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = credential("SKYRAMP_UI_USERNAME");
  const password = credential("SKYRAMP_UI_PASSWORD");
  const id = runId();
  const typedLong = `  Quarterly inventory reconciliation report for the north warehouse loading dock and returns area ${id}  `;
  const longName = typedLong.trim();
  const special = `<b>Tom & "Jerry's"</b> café ✓ ${id}`;
  const login = new LoginPage(page);
  const items = new ItemsPage(page);

  await test.step("1. sign in", async () => {
    await login.goto();
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add an item with a long name padded with spaces", async () => {
    const response = await items.add(typedLong);
    checkRequestPayload(response.request().postDataJSON(), { name: typedLong });
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.rowTitled(longName)).toHaveCount(1);
  });

  await test.step("3. hover the long-name row", async () => {
    const row = items.rowTitled(longName);
    await expect.soft(row).toHaveCount(1);
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", longName);
    await expect.soft(row).toHaveText(longName, { useInnerText: false });
  });

  await test.step("4. add an item with HTML-like and special characters", async () => {
    const response = await items.add(special);
    checkRequestPayload(response.request().postDataJSON(), { name: special });
    const row = items.list.getByText(special, { exact: true });
    await expect.soft(row).toHaveCount(1);
    await expect.soft.poll(() => row.evaluate((el) => el.childElementCount)).toBe(0);
    await expect.soft.poll(() => items.rows.evaluateAll((els) => els.filter((el) => el.childElementCount > 0).length)).toBe(0);
  });

  await test.step("5. hover the special-character row", async () => {
    const row = items.rowTitled(special);
    await expect.soft(row).toHaveCount(1);
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", special);
  });

  const checkOutcome = async () => {
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    for (const name of [longName, special]) {
      const row = items.rowTitled(name);
      await expect.soft(row).toHaveCount(1);
      await row.hover();
      await expect.soft(row).toHaveAttribute("title", name);
      await expect.soft(row).toHaveText(name, { useInnerText: false });
    }
    await expect.soft.poll(() => items.rowTitled(special).evaluate((el) => el.childElementCount)).toBe(0);
    const rows = await items.rowTitlesAndTexts();
    const longAt = rows.findIndex((r) => r.title === longName);
    const specialAt = rows.findIndex((r) => r.title === special);
    // Other tests may add items at the same time, so only the order of this test's two rows is checked.
    expect.soft(longAt).toBeGreaterThanOrEqual(0);
    expect.soft(specialAt).toBeGreaterThan(longAt);
    expect.soft(rows.filter((r) => r.title !== r.text)).toEqual([]);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.newItem).toHaveValue("");
  };

  await test.step("6. reload the Items page and hover both rows again", async () => {
    await checkOutcome();
    await items.goto();
    await checkOutcome();
  });
});
