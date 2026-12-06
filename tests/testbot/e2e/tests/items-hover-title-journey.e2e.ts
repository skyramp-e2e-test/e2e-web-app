// Journey: sign in, add an item with a long name, hover it to read the full name, and find it again after a reload.
// The app has no endpoint that deletes items, so the item this test adds stays; it is named uniquely ("Journey-...").
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { apiItemNames, baseUrl, itemNamed, listedItems, uniqueName } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item with a long name, and hover it to read the full name", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const prefix = uniqueName("Journey-");
  const name = prefix + "x".repeat(300 - prefix.length);
  const email = process.env.SKYRAMP_UI_USERNAME;

  await test.step("1. sign in on /login and land on /items", async () => {
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) {
      throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
    }
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add an item with a long name", async () => {
    await page.getByLabel("New item").fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft(itemNamed(page, name)).toHaveText(name);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("3. hover the new item and read its title", async () => {
    const item = itemNamed(page, name);
    await item.hover();
    await expect.soft(item).toHaveAttribute("title", name);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
  });

  await test.step("4. reload /items and find the item, text and title both the full name", async () => {
    // Other tests may add items meanwhile: reload until the page and the API agree on one snapshot.
    await expect(async () => {
      await page.reload();
      await expect(itemNamed(page, name)).toHaveText(name);
      const shown = await listedItems(page);
      const fromApi = await apiItemNames(page);
      expect(shown.map((i) => i.text)).toEqual(fromApi);
    }).toPass({ timeout: 20000 });
    const item = itemNamed(page, name);
    await expect.soft(item).toHaveAttribute("title", name);
    for (const { text, title } of await listedItems(page)) {
      expect.soft(title, `title of the item "${text}"`).toBe(text);
    }
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
  });
});
