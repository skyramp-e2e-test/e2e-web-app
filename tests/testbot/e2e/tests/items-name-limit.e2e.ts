// Items page: the item name limit (EWA-10 AC1, AC2), seen through the add-item form.
// Started from a Skyramp walk of the Items page.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { uniqueItemName } from "../support/item-names";

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

function itemsPage(page: Page) {
  return {
    input: page.getByTestId("item-name-input"),
    submit: page.getByTestId("add-item-submit"),
    error: page.getByTestId("item-error"),
    list: page.getByTestId("items-list"),
    itemNamed: (name: string) => page.getByTestId("items-list").getByTestId("item").filter({ hasText: new RegExp(`^${name}$`) }),
  };
}

async function openItemsPage(page: Page) {
  await page.goto(`${baseUrl}/items`);
  const items = itemsPage(page);
  // The list is loaded once the seeded health-check item, or any item, is shown; the form is ready when its input is.
  await expect(items.input).toBeEditable();
  return items;
}

/** Types `name` and clicks Add item; returns the POST /api/items response the click caused, its request body checked. */
async function addItem(page: Page, name: string) {
  const items = itemsPage(page);
  await items.input.fill(name);
  await expect(items.input).toHaveValue(name);
  const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await items.submit.click();
  const response = await responsePromise;
  // Validate request payload
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response;
}

async function expectAddedAndShown(page: Page, name: string) {
  const items = itemsPage(page);
  await expect(items.itemNamed(name)).toHaveCount(1);
  await expect(items.itemNamed(name)).toHaveText(name);
  await expect(items.error).toBeHidden();
  await expect(items.input).toHaveValue("");
}

async function expectRefusedWithLimit(page: Page, name: string) {
  const items = itemsPage(page);
  await expect(items.error).toBeVisible();
  await expect(items.error).toContainText("60");
  await expect(items.itemNamed(name)).toHaveCount(0);
}

// EWA-10 AC2 on the Items page
test("a 60-character name typed on the Items page appears in the items list", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  // Wrap playwright page with Skyramp page
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueItemName(60, "e");
  await openItemsPage(page);
  const response = await addItem(page, name);
  expect(response.status()).toBe(201);
  await expectAddedAndShown(page, name);
});

// EWA-10 AC1 on the Items page
test("a 61-character name typed on the Items page is rejected with an error naming 60", async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueItemName(61, "o");
  await openItemsPage(page);
  const response = await addItem(page, name);
  expect.soft(response.status()).toBe(400);
  await expectRefusedWithLimit(page, name);
});

// Journey: add an item on the Items page and see the name limit enforced (EWA-10 AC2 then AC1)
test("user adds a 60-character item and is refused a 61-character one on the Items page", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);
  const name60 = uniqueItemName(60, "j");
  const name61 = uniqueItemName(61, "k");
  await openItemsPage(page);

  await test.step("1. add a 60-character name and see it listed, also after a reload", async () => {
    await addItem(page, name60);
    await expectAddedAndShown(page, name60);
    await page.reload();
    await expect(itemsPage(page).input).toBeEditable();
    await expect.soft(itemsPage(page).itemNamed(name60)).toHaveText(name60);
  });

  await test.step("2. try a 61-character name and see it rejected with an error naming 60", async () => {
    await addItem(page, name61);
    await expect.soft(itemsPage(page).error).toBeVisible();
    await expect.soft(itemsPage(page).error).toContainText("60");
    await expect.soft(itemsPage(page).itemNamed(name61)).toHaveCount(0);
  });
});
