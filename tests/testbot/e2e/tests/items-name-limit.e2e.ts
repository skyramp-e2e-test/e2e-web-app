// Items page: name length limit (EWA-10 AC1, EWA-10 AC2).
// Started from a Skyramp walk recording of the Items page.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000"));

test.use({
  viewport: { width: 1280, height: 900 },
});

// A run-unique name of exactly `length` characters.
function uniqueName(length: number, fill: string): string {
  const prefix = `ui${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}-`;
  return prefix + fill.repeat(length - prefix.length);
}

class ItemsPage {
  constructor(readonly page: Page) {}
  get userStatus() { return this.page.getByTestId("user-status"); }
  get nameInput() { return this.page.getByTestId("item-name-input"); }
  get submit() { return this.page.getByTestId("add-item-submit"); }
  get error() { return this.page.getByTestId("item-error"); }
  get list() { return this.page.getByTestId("items-list"); }
  item(name: string) { return this.list.getByTestId("item").filter({ hasText: new RegExp(`^${name}$`) }); }

  async signIn() {
    // Credentials read from the environment — never recorded into this file.
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
      throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in");
    }
    await this.page.goto(`${baseUrl}/login`);
    await this.page.getByLabel("Email").fill(username);
    await this.page.getByLabel("Password").fill(password);
    await this.page.getByRole("button", { name: "Sign in" }).click();
    await expect(this.page).toHaveURL(/\/items$/);
    await expect(this.userStatus).toHaveText(`Signed in as ${username}`);
    return username;
  }

  // Adds a name and checks the request body the page sent.
  async add(name: string) {
    await this.nameInput.fill(name);
    const responsePromise = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await this.submit.click();
    const response = await responsePromise;
    // Validate request payload
    checkRequestPayload(response.request().postDataJSON(), { name });
    return response;
  }
}

async function open(page: Page) {
  page.setDefaultTimeout(pageTimeout);
  // Wrap playwright page with Skyramp page
  return new ItemsPage(newSkyrampPlaywrightPage(page));
}

// Items have no delete route: names added here stay in the app; each is run-unique.

test("adding a 61-character name on the Items page shows the 60-character limit and adds nothing", async ({ page }) => {
  const items = await open(page);
  await items.signIn();
  const name = uniqueName(61, "z");
  const response = await items.add(name);
  expect.soft(response.status()).toBe(400);
  await expect.soft(items.error).toBeVisible();
  await expect.soft(items.error).toContainText("60");
  await expect.soft(items.nameInput).toHaveValue(name);
  await expect.soft(items.item(name)).toHaveCount(0);
  await page.reload();
  await expect(items.userStatus).toHaveText(/Signed in as/);
  await expect(items.item(name)).toHaveCount(0);
});

test("adding a 60-character name on the Items page lists it", async ({ page }) => {
  const items = await open(page);
  await items.signIn();
  const name = uniqueName(60, "y");
  const response = await items.add(name);
  expect.soft(response.status()).toBe(201);
  await expect.soft(items.item(name)).toHaveCount(1);
  await expect.soft(items.error).toBeHidden();
  await expect.soft(items.nameInput).toHaveValue("");
});

test("Items page journey: a 61-character name gets the 60-character error, then a 60-character name appears in the list", async ({ page }) => {
  test.setTimeout(60000);
  const items = await open(page);
  const longName = uniqueName(61, "z");
  const okName = uniqueName(60, "y");
  let username = "";

  await test.step("1. sign in on /login and land on the Items page", async () => {
    username = await items.signIn();
  });

  await test.step("2. submit a 61-character name and see the 60-character error", async () => {
    await items.add(longName);
    await expect.soft(items.error).toBeVisible();
    await expect.soft(items.error).toContainText("60");
    await expect.soft(items.item(longName)).toHaveCount(0);
  });

  await test.step("3. submit a 60-character name and see it in the list", async () => {
    await items.add(okName);
    await expect.soft(items.error).toBeHidden();
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.item(okName)).toHaveCount(1);
  });

  await test.step("outcome persists after reload", async () => {
    await page.reload();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.item(okName)).toHaveCount(1);
    await expect.soft(items.item(longName)).toHaveCount(0);
  });
});
