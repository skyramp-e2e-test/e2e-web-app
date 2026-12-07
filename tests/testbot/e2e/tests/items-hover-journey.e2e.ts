// Journey: sign in, add an item with a long name, and see its full name on hover, before and after a reload.
// Drafted with the Skyramp walk helper, then extended with hover, list and reload checks.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, pagesUrl, uniqueSuffix } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user adds a long-named item and sees its full name on hover, before and after reload", async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this journey signs in");
  }
  const name = `Journey ${uniqueSuffix()}-`.padEnd(296, "x") + "-END";
  // An item that is already in the list when the user arrives, found by its own name.
  const existingName = `Existing ${uniqueSuffix()}`;
  await createItem(request, existingName);
  const items = new ItemsPage(page);
  let countBeforeAdd = 0;

  await test.step("1. sign in and land on /items", async () => {
    await page.goto(`${pagesUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. hover existing items: title equals visible text and GET /api/items name", async () => {
    await expect(async () => {
      const names = (await listItems(request)).map((i) => i.name);
      await expect(items.items).toHaveCount(names.length, { timeout: 2000 });
      const entries = await items.entries();
      expect(entries.map((e) => e.text)).toEqual(names);
      expect(entries.map((e) => e.title)).toEqual(names);
      countBeforeAdd = names.length;
    }).toPass({ timeout: 20000 });
    const existing = items.itemWithText(existingName);
    await expect(existing).toHaveCount(1);
    expect.soft(await items.hoverTitle(existing)).toBe(existingName);
    await expect.soft(existing).toHaveJSProperty("textContent", existingName);
  });

  await test.step("3. add a 300-character name through the form", async () => {
    await items.newItemInput.fill(`  ${name}  `);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItemButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    await expect.soft(items.items).toHaveCount(countBeforeAdd + 1);
    // The new entry is the last one in the list.
    await expect.soft.poll(async () => (await items.entries()).at(-1)?.text).toBe(name);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("4. hover the new item: its title is the whole 300-character name", async () => {
    const added = items.itemWithText(name.slice(0, 40));
    await expect(added).toHaveCount(1);
    const title = await items.hoverTitle(added);
    expect.soft(title).toBe(name);
    expect.soft(title?.length).toBe(300);
    await expect.soft(added).toHaveJSProperty("textContent", name);
  });

  await test.step("5. reload and hover the new item again", async () => {
    await page.reload();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue("");
    const stored = await listItems(request);
    const names = stored.map((i) => i.name);
    // The item just added is the last one by id (other runs may add more after it).
    const index = names.indexOf(name);
    expect(index).toBeGreaterThanOrEqual(countBeforeAdd);
    await expect(items.items).toHaveCount(names.length);
    const entries = await items.entries();
    expect.soft(entries.map((e) => e.text)).toEqual(names);
    expect.soft(entries.map((e) => e.title)).toEqual(names);
    expect.soft(entries[index]?.title).toBe(name);
    const added = items.itemWithText(name.slice(0, 40));
    await expect(added).toHaveCount(1);
    const title = await items.hoverTitle(added);
    expect.soft(title).toBe(name);
    expect.soft(title?.length).toBe(300);
    await expect.soft(added).toHaveJSProperty("textContent", name);
  });
});
