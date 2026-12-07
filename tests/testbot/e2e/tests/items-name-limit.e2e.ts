// Items page and the item-name limit of EWA-10 (AC1, AC2), driven through the browser.
// Recorded with the Skyramp walk helper (skyramp generate ui rest) and then strengthened.
// The app has no route to delete an item, so items made here stay; all start with "ewa10-"
// (.skyramp/cleanup/ewa10-items.sh removes them).
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { NAME_LIMIT, uniqueItemName } from "../support/item-names";

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

/** Signs in with the login the run provides and checks the Items page shows who is signed in. */
async function signIn(page: Page) {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (username === undefined || password === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login");
  }
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId("email-input").fill(username);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
}

/** Types a name, clicks Add item and returns the POST /api/items response, checking the request carried that name. */
async function addItem(page: Page, name: string) {
  await page.getByTestId("item-name-input").fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await page.getByTestId("add-item-submit").click();
  const response = await responsePromise;
  // Validate request payload
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response;
}

function itemNamed(page: Page, name: string) {
  return page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
}

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("Items page refuses a 61-character name with the 60-character limit and lists nothing", async ({ page }) => {
  // Wrap playwright page with Skyramp page
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueItemName("ui61", 61);
  await signIn(page);
  await addItem(page, name);
  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toContainText(String(NAME_LIMIT));
  await expect(itemNamed(page, name)).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("user-status")).toContainText("Signed in as");
  await expect(itemNamed(page, name)).toHaveCount(0);
});

test("Items page adds a 60-character name and shows it in the list", async ({ page }) => {
  // Wrap playwright page with Skyramp page
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueItemName("ui60", 60);
  await signIn(page);
  const response = await addItem(page, name);
  expect(response.status()).toBe(201);
  await expect(itemNamed(page, name)).toHaveText([name]);
  await expect(page.getByTestId("item-error")).toBeHidden();
  await expect(page.getByTestId("item-name-input")).toHaveValue("");
});

test("journey: add a 60-character item, then see a 61-character one refused", async ({ page }) => {
  test.setTimeout(60000);
  // Wrap playwright page with Skyramp page
  page = newSkyrampPlaywrightPage(page);
  const name60 = uniqueItemName("j60", 60);
  const name61 = uniqueItemName("j61", 61);

  await test.step("1. sign in at /login and land on the Items page", async () => {
    await signIn(page);
  });

  await test.step("2. add a 60-character name", async () => {
    await addItem(page, name60);
    await expect.soft(itemNamed(page, name60)).toHaveText([name60]);
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("3. add a 61-character name and see it refused", async () => {
    await addItem(page, name61);
    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toContainText(String(NAME_LIMIT));
    await expect.soft(itemNamed(page, name61)).toHaveCount(0);
  });

  await test.step("outcome after reload: the 60-character item is listed, the 61-character one is not", async () => {
    await page.reload();
    await expect(page.getByTestId("user-status")).toContainText("Signed in as");
    await expect.soft(itemNamed(page, name60)).toHaveText([name60]);
    await expect.soft(itemNamed(page, name61)).toHaveCount(0);
  });
});
