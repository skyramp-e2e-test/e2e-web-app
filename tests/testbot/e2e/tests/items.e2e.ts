// Browser tests for the Items page (EWA-9 AC1, AC2). Recorded with the Skyramp walk helper, then strengthened.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { execFileSync } from "child_process";
import * as path from "path";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

// Message the base build's POST /api/items answers for an empty name, which the page shows in item-error.
const NAME_REQUIRED = "name is required";

test.use({ viewport: { width: 1280, height: 900 } });

// The app has no route to delete items; remove what these tests stored from the database.
test.afterAll(() => {
  const script = path.resolve(__dirname, "../../../../.skyramp/cleanup/remove-test-items.sh");
  try {
    execFileSync("bash", [script], { stdio: "ignore" });
  } catch {
    // best effort; the run's cleanup command runs it again
  }
});

class ItemsPage {
  constructor(readonly page: Page) {}
  userStatus = () => this.page.getByTestId("user-status");
  nameInput = () => this.page.getByRole("textbox", { name: "New item" });
  addButton = () => this.page.getByRole("button", { name: "Add item" });
  error = () => this.page.getByTestId("item-error");
  list = () => this.page.getByTestId("items-list");
  entries = () => this.list().getByTestId("item");
  blankEntries = () => this.entries().filter({ hasText: /^\s*$/ });

  async signIn() {
    const username = process.env.SKYRAMP_UI_USERNAME as string;
    const password = process.env.SKYRAMP_UI_PASSWORD as string;
    if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
    await this.page.goto(`${baseUrl}/login`);
    await this.page.getByTestId("email-input").fill(username);
    await this.page.getByTestId("password-input").fill(password);
    await this.page.getByTestId("login-submit").click();
    await this.page.waitForURL(`${baseUrl}/items`);
    await expect(this.userStatus()).toHaveText(`Signed in as ${username}`);
    return username;
  }

  // Entry texts once the list has loaded (the list is filled by a GET /api/items after load).
  async loadedEntries(): Promise<string[]> {
    await this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET").catch(() => undefined);
    return this.entries().allTextContents();
  }

  async reload(): Promise<string[]> {
    const listed = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.goto(`${baseUrl}/items`);
    await listed;
    return this.entries().allTextContents();
  }

  // The page refused an empty name: item-error shows the name-required message, or the browser's
  // required-field validation blocked the submit.
  async expectNameRequiredShown() {
    await expect
      .configure({ soft: true })
      .poll(async () => {
        const blocked = await this.nameInput().evaluate((el: HTMLInputElement) => el.validity.valueMissing);
        if (blocked) return "blocked";
        return (await this.error().isVisible()) ? (await this.error().textContent()) || "" : "hidden";
      })
      .toMatch(new RegExp(`^(blocked|.*${NAME_REQUIRED}.*)$`));
  }
}

const unique = () => `tb-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const blanks = (entries: string[]) => entries.filter((e) => e.trim() === "").length;

async function openItems(page: Page) {
  page.setDefaultTimeout(pageTimeout);
  const skyPage = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(skyPage);
  const listed = skyPage.waitForResponse((r: any) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  const user = await items.signIn();
  await listed.catch(() => undefined);
  return { items, user, before: await items.entries().allTextContents() };
}

// Submits an invalid name and checks the page refuses it, before and after a reload.
async function expectEmptyNameRefused(page: Page, value: string) {
  const { items, before } = await openItems(page);
  await items.nameInput().fill(value);
  await items.addButton().click();
  await items.expectNameRequiredShown();
  await expect.soft(items.blankEntries()).toHaveCount(blanks(before));
  const afterReload = await items.reload();
  expect.soft(blanks(afterReload)).toBe(blanks(before));
  expect.soft(afterReload.slice(0, before.length)).toEqual(before);
}

test("an item added on the Items page is still listed after a reload", async ({ page }) => {
  test.setTimeout(60000);
  const { items, before } = await openItems(page);
  const name = `Reload item ${unique()}`;
  await items.nameInput().fill(name);
  const responsePromise = items.page.waitForResponse((r: any) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await items.addButton().click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  await expect(items.entries().filter({ hasText: name })).toHaveText([name]);

  const afterReload = await items.reload();
  expect(afterReload.filter((e) => e === name)).toEqual([name]);
  expect(afterReload.slice(0, before.length)).toEqual(before);
});

test("an empty name on the Items page shows a message and adds no item, also after a reload", async ({ page }) => {
  test.setTimeout(60000);
  await expectEmptyNameRefused(page, "");
});

test("a whitespace-only name on the Items page shows a message and adds no item, also after a reload", async ({ page }) => {
  test.setTimeout(60000);
  await expectEmptyNameRefused(page, "   ");
});

test("journey: add an item and see it is still there after reloading", async ({ page }) => {
  test.setTimeout(90000);
  let items!: ItemsPage;
  let before: string[] = [];
  let user = "";
  const name = `Journey item ${unique()}`;

  await test.step("1. sign in at /login and land on /items", async () => {
    ({ items, user, before } = await openItems(page));
    await expect(items.page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. type a unique name into New item and click Add item", async () => {
    await items.nameInput().fill(name);
    const responsePromise = items.page.waitForResponse((r: any) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton().click();
    checkRequestPayload((await responsePromise).request().postDataJSON(), { name });
    await expect.soft(items.entries().filter({ hasText: name })).toHaveText([name]);
    await expect.soft(items.nameInput()).toHaveValue("");
    await expect.soft(items.error()).toBeHidden();
  });

  await test.step("3. reload /items and see the list kept every entry and the new name", async () => {
    const afterReload = await items.reload();
    expect.soft(afterReload.slice(0, before.length)).toEqual(before);
    expect.soft(afterReload.filter((e) => e === name)).toEqual([name]);
    expect.soft(afterReload.indexOf(name)).toBeGreaterThanOrEqual(before.length);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${user}`);
    await expect.soft(items.error()).toBeHidden();
  });
});

test("journey: try to add an item with no name", async ({ page }) => {
  test.setTimeout(90000);
  let items!: ItemsPage;
  let before: string[] = [];
  let user = "";

  await test.step("1. sign in at /login and land on /items", async () => {
    ({ items, user, before } = await openItems(page));
    await expect(items.page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step("2. leave New item empty and click Add item", async () => {
    await items.nameInput().fill("");
    await items.addButton().click();
    await expect.soft(items.error()).toBeVisible();
    await expect.soft(items.error()).toContainText(NAME_REQUIRED);
    await expect.soft(items.blankEntries()).toHaveCount(blanks(before));
  });

  await test.step("3. type only spaces into New item and click Add item", async () => {
    await items.nameInput().fill("   ");
    await items.addButton().click();
    await expect.soft(items.error()).toBeVisible();
    await expect.soft(items.error()).toContainText(NAME_REQUIRED);
    await expect.soft(items.blankEntries()).toHaveCount(blanks(before));
  });

  await test.step("4. reload /items and see the same entries, with no blank entry", async () => {
    const afterReload = await items.reload();
    expect.soft(blanks(afterReload)).toBe(blanks(before));
    expect.soft(afterReload.slice(0, before.length)).toEqual(before);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${user}`);
  });
});
