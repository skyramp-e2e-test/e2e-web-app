// Journey: sign in, add an item, and hover it to read its full name; it keeps that title after a reload.
// Drafted with the Skyramp walk helper, then fitted to the ItemsPage page object.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, listItems, runId } from "../support/items-page";

test("sign in, add an item and hover it to read its full name", async ({ page, request }) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(15_000);
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const name = `Journey item ${runId()} with a fairly long descriptive name that keeps going`;

  await test.step("1. sign in on /login", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. add an item with a long name", async () => {
    await items.nameInput.fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect(items.item(name)).toHaveCount(1);
    // The new entry is the last one: the order is what this checks.
    await expect.soft.poll(async () => (await items.entries()).at(-1)?.text).toBe(name);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new item", async () => {
    const li = items.item(name);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
  });

  await test.step("4. reload and hover the same item again", async () => {
    await page.reload();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect.soft.poll(async () => (await items.entries()).at(-1)).toEqual({ text: name, title: name });
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    // Every entry is an API item in id order, its text and hover title both the item's name.
    const entries = await items.entries();
    const api = await listItems(request);
    expect.soft(entries.map((e) => e.text)).toEqual(api.slice(0, entries.length).map((i) => i.name));
    expect.soft(entries.map((e) => e.title)).toEqual(api.slice(0, entries.length).map((i) => i.name));
  });
});
