// Browser tests of the Items page add-item form against the item-name limit (EWA-10 AC1, EWA-10 AC2).
// Started from Skyramp walk recordings; the request-body checks come from them.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { appUrl, itemNameOfLength } from "../support/item-names";

const baseUrl = appUrl();

test.use({ viewport: { width: 1280, height: 900 } });

class ItemsPage {
  constructor(readonly page: Page) {}
  get nameInput() {
    return this.page.getByTestId("item-name-input");
  }
  get submit() {
    return this.page.getByTestId("add-item-submit");
  }
  get error() {
    return this.page.getByTestId("item-error");
  }
  get list() {
    return this.page.getByTestId("items-list");
  }
  item(name: string) {
    return this.list.getByTestId("item").filter({ hasText: name });
  }
  /** Fills the name, submits, and returns the POST /api/items response after checking its request body. */
  async addItem(name: string) {
    await this.nameInput.fill(name);
    const posted = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await this.submit.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    return response;
  }
}

async function openItems(page: Page): Promise<ItemsPage> {
  const items = new ItemsPage(page);
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  await loaded;
  await expect(items.nameInput).toBeVisible();
  return items;
}

test("refuses a 61-character name on the Items page with an error stating the 60-character limit", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = await openItems(page);
  const name = itemNameOfLength(61, "r1e");

  await items.addItem(name);

  await expect.soft(items.error).toBeVisible();
  await expect.soft(items.error).toContainText(/\b60\b/);
  await expect.soft(items.item(name)).toHaveCount(0);
  await expect.soft(items.nameInput).toHaveValue(name);
});

test("adds a 60-character name on the Items page and shows it in the list", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = await openItems(page);
  const name = itemNameOfLength(60, "r2d");

  const response = await items.addItem(name);
  expect(response.status()).toBe(201);

  await expect(items.item(name)).toHaveCount(1);
  await expect(items.item(name)).toHaveText(name);
  await expect(items.error).toBeHidden();
  await expect(items.nameInput).toHaveValue("");
});

test("adding items at and past the name limit from the home page", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const tooLong = itemNameOfLength(61, "j1long");
  const atLimit = itemNameOfLength(60, "j1ok");
  const items = new ItemsPage(page);

  await test.step("1. open Items from the navigation", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-items").click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
    await expect(items.nameInput).toBeVisible();
    await expect(items.submit).toHaveText("Add item");
  });

  await test.step("2. a 61-character name is refused with the 60-character limit", async () => {
    await items.addItem(tooLong);
    await expect.soft(items.error).toBeVisible();
    await expect.soft(items.error).toContainText(/\b60\b/);
    await expect.soft(items.item(tooLong)).toHaveCount(0);
  });

  await test.step("3. a 60-character name is added and listed", async () => {
    await items.addItem(atLimit);
    await expect.soft(items.item(atLimit)).toHaveText(atLimit);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.nameInput).toHaveValue("");
  });

  await test.step("outcome after reload: only the 60-character name is listed", async () => {
    await page.reload();
    await expect(items.item(atLimit)).toHaveCount(1);
    await expect(items.item(atLimit)).toHaveText(atLimit);
    await expect(items.item(tooLong)).toHaveCount(0);
  });
});
