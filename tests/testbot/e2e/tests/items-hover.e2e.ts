import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl, createItem, listItemNames, runId } from "../pages/items-page";

function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must name the account to sign in as");
  return { username, password };
}

test("sign in, add an item and see its full name on hover", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const id = runId();
  // An item already in the list before the user arrives (items are never deleted, so the name is unique).
  const existing = `Existing item ${id}`;
  await createItem(request, existing);
  const name = `Hover journey ${id}`;
  const items = new ItemsPage(page);

  await test.step("1. sign in and land on the Items page", async () => {
    await page.goto(`${appUrl()}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${appUrl()}/items`);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. hover an item that was already listed", async () => {
    const item = items.itemNamed(existing);
    await expect.soft(item).toHaveCount(1);
    await item.hover();
    await expect.soft(item).toHaveAttribute("title", existing);
    await expect.soft(item).toHaveJSProperty("textContent", existing);
  });

  await test.step("3. add a new item through the form", async () => {
    await items.nameInput.fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    // Appended after what was already listed (other tests may add items at the same time,
    // so "after the existing item" rather than "last of the whole list").
    await expect.soft(items.itemNamed(name)).toHaveCount(1);
    const shown = (await items.textsAndTitles()).map((i) => i.text);
    expect.soft(shown.indexOf(name)).toBeGreaterThan(shown.indexOf(existing));
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. hover the new item", async () => {
    await items.itemNamed(name).hover();
    await expect.soft(items.itemNamed(name)).toHaveAttribute("title", name);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
  });

  await test.step("5. reload and hover the new item again", async () => {
    // Other tests may add items meanwhile: retry until a page load and an API read agree.
    await expect(async () => {
      await items.goto();
      await items.itemNamed(name).hover();
      await expect(items.itemNamed(name)).toHaveCount(1);
      const shown = await items.textsAndTitles();
      const apiNames = await listItemNames(request);
      expect(shown.map((i) => i.text)).toEqual(apiNames);
      expect(shown.map((i) => i.title)).toEqual(apiNames);
    }).toPass({ timeout: 20_000 });
    const shown = (await items.textsAndTitles()).map((i) => i.text);
    expect(shown.indexOf(existing)).toBeGreaterThanOrEqual(0);
    expect(shown.indexOf(existing)).toBeLessThan(shown.indexOf(name));
    await expect(page.getByTitle(name, { exact: true })).toBeVisible();
    await expect(items.itemNamed(name)).toHaveAttribute("title", name);
    await expect(items.itemNamed(name)).toHaveJSProperty("textContent", name);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect(items.nameInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });
});
