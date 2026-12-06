// Journey: sign in, add two items through the form, hover each to read its full name, reload (EWA-6).
// Items cannot be deleted through the app (it has no delete route), so the short name carries a run tag.
import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl, runTag } from "../pages/items-page";

const LONG_NAME = "Walk long item " + "abcdefghij".repeat(20) + " END";

test("sign in, add items, and hover them to read each full name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const username = process.env.SKYRAMP_UI_USERNAME!;
  const password = process.env.SKYRAMP_UI_PASSWORD!;
  const shortName = `Walk hover item ${runTag()}`;
  const items = new ItemsPage(page);
  let longBefore = 0;
  // Our short item, found by the name this test sent; the long name is fixed, so earlier runs may have left it too.
  const ours = () => ({ short: items.itemsNamed(shortName) });
  const ourOrder = () =>
    items.items.evaluateAll(
      (lis, [s, l, n]) => {
        const idxS = lis.findIndex((li) => li.textContent === s);
        const idxL = lis.map((li, i) => (li.textContent === l ? i : -1)).filter((i) => i >= 0)[n as number];
        return { shortFirst: idxS >= 0 && idxL !== undefined && idxS < idxL };
      },
      [shortName, LONG_NAME, longBefore] as const,
    );

  await test.step("1. sign in on /login and land on /items", async () => {
    await page.goto(`${appUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${appUrl}/items`);
    await loaded;
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    longBefore = await items.itemsNamed(LONG_NAME).count();
  });

  await test.step("2. add 'Walk hover item' through the form", async () => {
    const res = await items.add(shortName);
    expect.soft(res.body).toEqual({ name: shortName });
    await expect.soft(ours().short).toHaveCount(1);
    await expect.soft(ours().short).toHaveText(shortName);
    await expect.soft(items.newItemInput).toHaveValue("");
  });

  await test.step("3. add the long name through the form", async () => {
    const res = await items.add(LONG_NAME);
    expect.soft(res.body).toEqual({ name: LONG_NAME });
    await expect.soft(items.itemsNamed(LONG_NAME)).toHaveCount(longBefore + 1);
    expect.soft(await ourOrder()).toEqual({ shortFirst: true });
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. hover each item and read its full name", async () => {
    await ours().short.hover();
    await expect.soft(ours().short).toHaveAttribute("title", shortName);
    await expect.soft(page.getByTitle(shortName, { exact: true })).toHaveCount(1);
    // Every item named LONG_NAME, ours included, carries the whole 219-character name as its title.
    await expect.soft(items.itemsTitled(LONG_NAME)).toHaveCount(longBefore + 1);
    expect.soft(LONG_NAME.length).toBe(219);
  });

  await test.step("5. reload: same two items, same order, each titled with its full name", async () => {
    await page.reload();
    await expect(ours().short).toHaveCount(1);
    await expect(items.itemsNamed(LONG_NAME)).toHaveCount(longBefore + 1);
    expect(await ourOrder()).toEqual({ shortFirst: true });
    await ours().short.hover();
    await expect(ours().short).toHaveAttribute("title", shortName);
    await expect(ours().short).toHaveText(shortName);
    await expect(items.itemsTitled(LONG_NAME)).toHaveCount(longBefore + 1);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });
});
