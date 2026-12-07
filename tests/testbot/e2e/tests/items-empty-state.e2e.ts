// Items page: the empty-state message (EWA-8, Confluence page 1736705), listing and adding items
// (requirements.csv AC1), and the page's heading and add-item form (pasted text AC1, AC2).
// Drafted with the Skyramp walk helper, then strengthened to each case's expected outcome.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { createItem, emptyItems } from "../support/items-store";

const pageTimeout = 15000;
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

// Every test here sets the whole items table, so they run one at a time.
test.describe.configure({ mode: "serial" });

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
  emptyItems();
});

// The app has no delete endpoint: empty the table again so later tests see the app as it was.
test.afterEach(() => {
  emptyItems();
});

const isItemsGet = (r: { url(): string; request(): { method(): string } }) =>
  new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET";
const isItemsPost = (r: { url(): string; request(): { method(): string } }) =>
  new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST";

/** Opens /items and waits for the list it loads from GET /api/items. */
async function openItems(page: Page): Promise<void> {
  const loaded = page.waitForResponse(isItemsGet);
  await page.goto(`${baseUrl}/items`);
  expect((await loaded).status()).toBe(200);
}

/** Fills New item, clicks Add item and checks the POST /api/items body the page sent. */
async function addThroughForm(page: Page, name: string): Promise<number> {
  await page.getByLabel("New item").fill(name);
  const posted = page.waitForResponse(isItemsPost);
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response.status();
}

test("shows No items yet and no entries when no items are stored", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await openItems(page);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveCount(0);
});

test("hides the empty-state message on load when an item is stored", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await createItem("Existing item");
  await openItems(page);
  await expect(page.getByTestId("item")).toHaveText(["Existing item"]);
  await expect(page.getByTestId("items-empty")).toBeHidden();
});

test("adding the first item hides the empty-state message without a reload, and after one", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await openItems(page);
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("items-empty")).toBeVisible();

  expect(await addThroughForm(page, "First item")).toBe(201);
  await expect(page.getByTestId("item")).toHaveText(["First item"]);
  await expect(page.getByTestId("items-empty")).toBeHidden();

  await openItems(page);
  await expect(page.getByTestId("item")).toHaveText(["First item"]);
  await expect(page.getByTestId("items-empty")).toBeHidden();
});

test("a blank name on the empty page shows name is required and keeps No items yet", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await openItems(page);
  expect(await addThroughForm(page, "   ")).toBe(400);
  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is required");
  await expect(page.getByTestId("item")).toHaveCount(0);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
});

test("lists every stored item's name in id order and hides the empty-state message", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  for (const name of ["Alpha", "Beta", "Gamma"]) await createItem(name);
  await openItems(page);
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveText(["Alpha", "Beta", "Gamma"]);
  await expect(page.getByTestId("items-empty")).toBeHidden();
});

test("Add item lists the new name after the existing ones and clears the field", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await createItem("Existing item");
  await openItems(page);
  await expect(page.getByTestId("item")).toHaveText(["Existing item"]);

  const relisted = page.waitForResponse(isItemsGet);
  expect(await addThroughForm(page, "Second item")).toBe(201);
  await relisted;
  await expect(page.getByTestId("item")).toHaveText(["Existing item", "Second item"]);
  await expect(page.getByLabel("New item")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
  await expect(page.getByTestId("items-empty")).toBeHidden();
});

test("shows the labelled name field and the submit button of the add form", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await openItems(page);
  await expect(page.getByLabel("New item")).toBeVisible();
  await expect(page.getByLabel("New item")).toBeEditable();
  await expect(page.getByRole("button", { name: "Add item" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add item" })).toBeEnabled();
});

test("shows the expected level-one page heading", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await openItems(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Items");
});

test("journey: add the first item to an empty Items list", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await test.step("1. open the app and click Items in the nav", async () => {
    await page.goto(`${baseUrl}/`);
    const loaded = page.waitForResponse(isItemsGet);
    await page.getByTestId("nav-items").click();
    await loaded;
    await expect.soft(page.getByRole("heading", { name: "Items", level: 1 })).toHaveText("Items");
  });
  await test.step("2. see the empty list", async () => {
    await expect.soft(page.getByRole("heading", { name: "Items" })).toBeVisible();
    await expect.soft(page.getByTestId("items-empty")).toBeVisible();
    await expect.soft(page.getByTestId("items-empty")).toHaveText("No items yet");
    await expect.soft(page.getByTestId("item")).toHaveCount(0);
    await expect.soft(page.getByLabel("New item")).toBeVisible();
    await expect.soft(page.getByRole("button", { name: "Add item" })).toBeVisible();
  });
  await test.step("3. type First item and click Add item", async () => {
    expect.soft(await addThroughForm(page, "First item")).toBe(201);
    await expect.soft(page.getByTestId("item")).toHaveText(["First item"]);
    await expect.soft(page.getByTestId("items-empty")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
  await test.step("4. reload the page", async () => {
    const loaded = page.waitForResponse(isItemsGet);
    await page.reload();
    await loaded;
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Items");
    await expect.soft(page.getByTestId("item")).toHaveText(["First item"]);
    await expect.soft(page.getByTestId("items-empty")).toBeHidden();
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});

test("journey: try to add a blank item to an empty list", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await test.step("1. open the app and click Items in the nav", async () => {
    await page.goto(`${baseUrl}/`);
    const loaded = page.waitForResponse(isItemsGet);
    await page.getByTestId("nav-items").click();
    await loaded;
    await expect.soft(page.getByTestId("items-empty")).toHaveText("No items yet");
  });
  await test.step("2. type only spaces in New item and click Add item", async () => {
    expect.soft(await addThroughForm(page, "   ")).toBe(400);
    await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
    await expect.soft(page.getByTestId("item")).toHaveCount(0);
    await expect.soft(page.getByTestId("items-empty")).toBeVisible();
    await expect.soft(page.getByTestId("items-empty")).toHaveText("No items yet");
  });
});
