// Journey: sign in, add an item and hover it to read its full name.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, credentials, uniqueName } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item and hover it to read its full name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const { email } = credentials();
  const name = uniqueName("Journey hover item with a fairly long descriptive name to read in full");
  let before: string[] = [];
  let afterAdd: [string, string | null][] = [];

  await test.step("1. open home and click Login", async () => {
    await page.goto(`${baseUrl}/`);
    await items.navLogin.click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  await test.step("2. sign in", async () => {
    await items.signIn();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add an item through the form", async () => {
    // The list loads after the page; wait for user status as a sign the scripts ran, then read the list.
    await expect(items.userStatus).not.toHaveText("");
    before = await items.items.allTextContents();
    const response = await items.addItem(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect(items.item(name)).toHaveCount(1);
    await expect.soft.poll(async () => (await items.items.allTextContents()).at(-1)).toBe(name);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    const now = await items.items.allTextContents();
    // Earlier items keep their order; the new one follows them (other tests may add items concurrently).
    expect.soft(now.slice(0, before.length)).toEqual(before);
    expect.soft(now.filter((t) => t === name)).toEqual([name]);
  });

  await test.step("4. hover the new item", async () => {
    const added = items.item(name);
    expect.soft(await items.hoverTitle(added)).toBe(name);
    await expect.soft(added).toHaveAttribute("title", name);
    afterAdd = await items.textsAndTitles();
  });

  await test.step("5. reload and hover the same item again", async () => {
    await page.reload();
    const added = items.item(name);
    await expect(added).toHaveCount(1);
    expect.soft(await items.hoverTitle(added)).toBe(name);
    await expect.soft(added).toHaveAttribute("title", name);
    await expect.soft(added).toHaveText(name);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue("");
    const reloaded = await items.textsAndTitles();
    for (const [text, title] of reloaded) expect.soft(title).toBe(text);
    expect.soft(reloaded.slice(0, afterAdd.length)).toEqual(afterAdd);
    expect.soft(reloaded.map(([t]) => t).slice(0, before.length)).toEqual(before);
  });
});
