// Items page tests for the item-name length limit (EWA-10 AC1, AC2), started from a Skyramp walk recording.
// The app has no route to delete items, so items these tests add stay in the app;
// every name starts with "tb-nl-" so they can be found.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { uniqueName } from "../item-names";

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
  viewport: { width: 1280, height: 900 },
});

function loginCredentials(): { username: string; password: string } {
  // Credential(s) read from the environment, never recorded into this file.
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through the login page");
  }
  return { username, password };
}

async function signIn(page: Page): Promise<string> {
  const { username, password } = loginCredentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId("email-input").fill(username);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  return username;
}

/** Fills the Items form with name, submits it, checks the request body sent, and returns the response's status. */
async function addItem(page: Page, name: string): Promise<number> {
  await page.getByTestId("item-name-input").fill(name);
  await expect(page.getByTestId("item-name-input")).toHaveValue(name);
  const responsePromise = page.waitForResponse(
    (response) => response.url().endsWith("/api/items") && response.request().method() === "POST",
  );
  await page.getByTestId("add-item-submit").click();
  const response = await responsePromise;
  // Validate request payload
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response.status();
}

function listedItem(page: Page, name: string) {
  return page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
}

test.describe("Items page name length limit", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test("a 60-character name appears in the items list without an error", async ({ page }) => {
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName(60);
    await signIn(page);

    expect(await addItem(page, name)).toBe(201);

    await expect(listedItem(page, name)).toHaveText(name);
    await expect(page.getByTestId("item-error")).toBeHidden();
    await expect(page.getByTestId("item-name-input")).toHaveValue("");
  });

  test("a 61-character name shows an error stating the 60 limit and is not listed", async ({ page }) => {
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName(61);
    await signIn(page);

    await addItem(page, name);

    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toContainText("60");
    await page.reload();
    await expect(page.getByTestId("user-status")).toHaveText(/^Signed in as /);
    await expect(listedItem(page, name)).toHaveCount(0);
  });

  test("user adds items with names at and past the 60-character limit on the Items page", async ({ page }) => {
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const atLimit = uniqueName(60);
    const pastLimit = uniqueName(61);

    await test.step("1. sign in on /login and land on the Items page", async () => {
      await signIn(page);
    });

    await test.step("2. add a 60-character name: it is listed, no error, input cleared", async () => {
      expect.soft(await addItem(page, atLimit), "POST status for the 60-character name").toBe(201);
      await expect.soft(listedItem(page, atLimit)).toHaveText(atLimit);
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
      await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    });

    await test.step("3. add a 61-character name: refused with the 60 limit and not listed", async () => {
      expect.soft(await addItem(page, pastLimit), "POST status for the 61-character name").toBe(400);
      await expect.soft(page.getByTestId("item-error")).toBeVisible();
      await expect.soft(page.getByTestId("item-error")).toContainText("60");
      await expect.soft(listedItem(page, pastLimit)).toHaveCount(0);
    });

    await test.step("outcome after reload: the 60-character item persists, the 61-character one is not listed", async () => {
      await page.reload();
      await expect(page.getByTestId("user-status")).toHaveText(/^Signed in as /);
      await expect(listedItem(page, atLimit)).toHaveText(atLimit);
      await expect(listedItem(page, pastLimit)).toHaveCount(0);
    });
  });
});
