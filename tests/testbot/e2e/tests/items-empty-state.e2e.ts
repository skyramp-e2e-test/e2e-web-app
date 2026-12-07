// Journey J1 on /items against the real app (no network stubs). It needs an empty items table when it
// starts; playwright.config.ts runs one file at a time, and this file sorts before the others that add entries.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { baseUrl, itemsLoaded, itemsView, pageTimeout } from "./items-view";

// The app has no delete endpoint; .skyramp/cleanup/items-tests.sh removes the two entries this adds.
test.describe("items view journey", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test("J1 journey: sign in, empty list, add two entries, reload", async ({ page: rawPage, request }) => {
    test.setTimeout(60000);
    const page = newSkyrampPlaywrightPage(rawPage);
    const ui = itemsView(page);
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
      throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in");
    }

    await test.step("1. sign in and land on /items", async () => {
      await page.goto(`${baseUrl}/login`);
      await page.getByLabel("Email").fill(username);
      await page.getByLabel("Password").fill(password);
      const loaded = itemsLoaded(page);
      await page.getByRole("button", { name: "Sign in" }).click();
      await loaded;
      await expect.soft(page).toHaveURL(`${baseUrl}/items`);
      await expect.soft(ui.userStatus).toHaveText(`Signed in as ${username}`);
    });

    await test.step("2. empty view before any add", async () => {
      const apiItems = await (await request.get(`${baseUrl}/api/items`)).json();
      expect.soft(apiItems, "needs an empty items table").toEqual([]);
      await expect.soft(ui.heading).toHaveText("Items");
      await expect.soft(ui.newItem).toBeVisible();
      await expect.soft(ui.newItem).toBeEditable();
      await expect.soft(ui.addItem).toBeVisible();
      await expect.soft(ui.empty).toBeVisible();
      await expect.soft(ui.empty).toHaveText("No items yet");
      await expect.soft(ui.items).toHaveCount(0);
    });

    await test.step("3. add First item", async () => {
      await ui.newItem.fill("First item");
      const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
      await ui.addItem.click();
      const response = await posted;
      checkRequestPayload(response.request().postDataJSON(), { name: "First item" });
      expect.soft(response.status()).toBe(201);
      await expect.soft(ui.items).toHaveText(["First item"]);
      await expect.soft(ui.empty).toBeHidden();
      await expect.soft(ui.newItem).toHaveValue("");
      await expect.soft(ui.error).toBeHidden();
    });

    await test.step("4. add Second item", async () => {
      await ui.newItem.fill("Second item");
      const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
      await ui.addItem.click();
      const response = await posted;
      checkRequestPayload(response.request().postDataJSON(), { name: "Second item" });
      expect.soft(response.status()).toBe(201);
      await expect.soft(ui.items).toHaveCount(2);
      await expect.soft(ui.items).toHaveText(["First item", "Second item"]);
      await expect.soft(ui.empty).toBeHidden();
    });

    await test.step("5. reload: the two items are still listed", async () => {
      const loaded = itemsLoaded(page);
      await page.reload();
      await loaded;
      await expect.soft(ui.heading).toHaveText("Items");
      await expect.soft(ui.userStatus).toHaveText(`Signed in as ${username}`);
      await expect.soft(ui.newItem).toHaveValue("");
      await expect.soft(ui.addItem).toBeVisible();
      await expect.soft(ui.items).toHaveText(["First item", "Second item"]);
      await expect.soft(ui.empty).toBeHidden();
      await expect.soft(ui.error).toBeHidden();
    });
  });
});
