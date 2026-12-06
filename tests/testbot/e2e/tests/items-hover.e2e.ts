import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, uniqueName } from "../pages/items-page";

// Signs in, adds an item through the form, and reads its full name from the hover text.
// The items API has no delete endpoint, so the uniquely named item stays in the app.
test("sign in, add an item, and hover it to read its full name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const name = `${uniqueName("Journey hover item")} `.padEnd(120, "y");
  const items = new ItemsPage(page);

  await test.step("1. sign in", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toContainText(`Signed in as ${email}`);
  });

  await test.step("2. add a long item name with surrounding spaces", async () => {
    await items.nameInput.fill(`  ${name}  `);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    expect.soft(response.status()).toBe(201);
    await expect(items.item(name)).toHaveCount(1);
    // The new item is appended at the end of the list.
    await expect.soft.poll(async () => (await items.entries()).at(-1)?.text).toBe(name);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new item", async () => {
    const entry = items.item(name);
    await entry.hover();
    await expect.soft(entry).toHaveAttribute("title", name);
    await expect.soft(entry).toHaveText(name);
    await expect.soft(items.titled(name)).toHaveCount(1);
  });

  await test.step("4. reload and check the item is still listed with its full name", async () => {
    await page.reload();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.nameInput).toHaveValue("");
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await expect.soft.poll(async () => (await items.entries()).at(-1)?.text).toBe(name);
    await expect.soft(entry).toHaveAttribute("title", name);
    await expect.soft(entry).toHaveText(name);
    await expect.soft(items.titled(name)).toHaveCount(1);
    const entries = await items.entries();
    for (const { title, text } of entries) {
      expect.soft(title, `title of the entry ${JSON.stringify(text)}`).toBe(text);
    }
  });
});
