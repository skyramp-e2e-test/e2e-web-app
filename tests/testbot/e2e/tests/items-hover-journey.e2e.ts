// Journey: sign in, add an item and hover it to read its full name.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, uniqueSuffix } from "../pages/items-page";

test("sign in, add a long-named item and hover it to read its full name", async ({ page, request }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME as string;
  const password = process.env.SKYRAMP_UI_PASSWORD as string;
  const name =
    "Annual maintenance schedule for the downtown office building covering elevators, " +
    `heating, ventilation and fire safety inspections ${uniqueSuffix()}`;
  let createdId = 0;

  await test.step("1. sign in on /login", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add the item through New item", async () => {
    const { body, created } = await items.addItem(`  ${name}  `);
    checkRequestPayload(body, { name: `  ${name}  ` });
    createdId = created.id;
    expect.soft(created.name).toBe(name);
    // The new entry comes last of the items stored up to it (later ones are other tests').
    const { shown, stored } = await items.textsUpTo(request, createdId);
    expect.soft(stored.at(-1)).toBe(name);
    expect.soft(shown).toEqual(stored);
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new item", async () => {
    const entry = items.item(name);
    await entry.hover();
    await expect.soft(entry).toHaveAttribute("title", name);
    const entries = await items.entries();
    for (const { text, title } of entries) {
      expect.soft(title, `title of the entry "${text}"`).toBe(text);
    }
    const { shown, stored } = await items.textsUpTo(request, createdId);
    expect.soft(shown).toEqual(stored);
  });

  await test.step("4. reload and hover the same item", async () => {
    await items.open();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    const entry = items.item(name);
    await entry.hover();
    await expect.soft(entry).toHaveAttribute("title", name);
    const entries = await items.entries();
    for (const { text, title } of entries) {
      expect.soft(title, `title of the entry "${text}"`).toBe(text);
    }
    // Still listed last of the items stored up to it, with the same text, in stored order.
    const { shown, stored } = await items.textsUpTo(request, createdId);
    expect.soft(stored.at(-1)).toBe(name);
    expect.soft(shown).toEqual(stored);
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
