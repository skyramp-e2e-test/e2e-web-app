import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl } from "../pages/items-page";

test("sign in, add an item and hover it to read its full name", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const itemsPage = new ItemsPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  // Items have no delete endpoint (src/app.js): the name is unique to the run.
  const name = `Quarterly planning notes for the north region team ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await test.step("1. sign in and land on /items", async () => {
    await page.goto(`${appUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${appUrl}/items`);
    await expect.soft(itemsPage.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add the item through the form", async () => {
    const response = await itemsPage.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(itemsPage.item(name)).toHaveCount(1);
    await expect.soft(itemsPage.nameInput).toHaveValue("");
    await expect.soft(itemsPage.error).toBeHidden();
  });

  await test.step("3. hover the new item: its title is the full name", async () => {
    await itemsPage.item(name).hover();
    await expect.soft(itemsPage.item(name)).toHaveAttribute("title", name);
  });

  await test.step("4. reload and hover again: every item's title is its own name", async () => {
    const loaded = await itemsPage.goto();
    await expect.soft(itemsPage.userStatus).toHaveText(`Signed in as ${email}`);
    expect.soft(loaded.map((i) => i.name)).toContain(name);
    await expect.soft(itemsPage.items).toHaveText(loaded.map((i) => i.name));
    await expect.soft(itemsPage.item(name)).toHaveCount(1);
    await itemsPage.item(name).hover();
    await expect.soft(itemsPage.item(name)).toHaveAttribute("title", name);
    const titles = await itemsPage.items.evaluateAll((els) => els.map((el) => el.getAttribute("title")));
    expect.soft(titles).toEqual(loaded.map((i) => i.name));
    await expect.soft(itemsPage.nameInput).toHaveValue("");
    await expect.soft(itemsPage.error).toBeHidden();
  });
});
