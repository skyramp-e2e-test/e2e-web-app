// Browser tests for public/items.html (EWA-8 AC1-AC2, Confluence page 1736705 AC1,
// requirements.csv AC1, Pasted text AC1-AC2).
// Drafted with the Skyramp walk helper, then fitted and strengthened by hand.
import { execFileSync } from "child_process";
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { APIRequestContext, Page } from "@playwright/test";

const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

// These tests need an empty table, and the app has no delete API: they empty it through the
// database container, so they run one at a time.
test.describe.configure({ mode: "serial" });

function emptyItemsTable(): void {
  execFileSync(
    "docker",
    [
      "compose",
      "-p",
      process.env.COMPOSE_PROJECT_NAME || "e2e-web-app-sut",
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      "app",
      "-d",
      "app",
      "-q",
      "-c",
      "TRUNCATE items RESTART IDENTITY",
    ],
    { stdio: "pipe" },
  );
}

function apiHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function addItemThroughApi(request: APIRequestContext, name: string): Promise<void> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: apiHeaders() });
  expect(res.status()).toBe(201);
}

async function openItemsPage(page: Page): Promise<void> {
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  await loaded;
}

async function submitItem(page: Page, name: string) {
  await page.getByLabel("New item").fill(name);
  const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Add item" }).click();
  return posted;
}

test.beforeEach(() => {
  emptyItemsTable();
});

test.afterEach(() => {
  emptyItemsTable();
});

test("journey: open the empty list page, add two entries, reload", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);

  await test.step("1. open home and follow the nav link to the list page", async () => {
    await page.goto(`${baseUrl}/`);
    const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.getByTestId("nav-items").click();
    await loaded;
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByRole("heading", { level: 1 })).toHaveText("Items");
  });

  await test.step("2. empty list page shows the empty-state message and the form", async () => {
    await expect.soft(page.getByTestId("items-empty")).toBeVisible();
    await expect.soft(page.getByTestId("items-empty")).toHaveText("No items yet");
    await expect.soft(page.getByTestId("item")).toHaveCount(0);
    await expect.soft(page.getByLabel("New item")).toBeVisible();
    await expect.soft(page.getByLabel("New item")).toBeEditable();
    await expect.soft(page.getByRole("button", { name: "Add item" })).toBeVisible();
  });

  await test.step("3. whitespace-only name is refused and the empty-state message stays", async () => {
    const res = await submitItem(page, "   ");
    checkRequestPayload(res.request().postDataJSON(), { name: "   " });
    await expect.soft(page.getByTestId("item-error")).toBeVisible();
    await expect.soft(page.getByTestId("item-error")).toHaveText("name is required");
    await expect.soft(page.getByTestId("items-empty")).toBeVisible();
    await expect.soft(page.getByTestId("items-empty")).toHaveText("No items yet");
    await expect.soft(page.getByTestId("item")).toHaveCount(0);
  });

  await test.step("4. first entry is listed and the empty-state message hides without reload", async () => {
    const res = await submitItem(page, "Walk apple");
    checkRequestPayload(res.request().postDataJSON(), { name: "Walk apple" });
    await expect.soft(page.getByTestId("item")).toHaveText(["Walk apple"]);
    await expect.soft(page.getByTestId("items-empty")).toBeHidden();
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("5. second entry is listed after the first", async () => {
    const res = await submitItem(page, "Walk banana");
    checkRequestPayload(res.request().postDataJSON(), { name: "Walk banana" });
    await expect.soft(page.getByTestId("item")).toHaveText(["Walk apple", "Walk banana"]);
    await expect.soft(page.getByTestId("items-empty")).toBeHidden();
  });

  await test.step("6. after reload both entries remain and the empty-state message stays hidden", async () => {
    await openItemsPage(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Items");
    await expect(page.getByTestId("user-status")).toHaveText("You are not signed in.");
    await expect(page.getByTestId("item")).toHaveText(["Walk apple", "Walk banana"]);
    await expect(page.getByTestId("items-empty")).toBeHidden();
    await expect(page.getByTestId("item-error")).toBeHidden();
    await expect(page.getByLabel("New item")).toHaveValue("");
  });
});

test("list page shows its heading, name field and submit button", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await openItemsPage(page);
  await expect(page.getByRole("heading", { name: "Items", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Items");
  await expect(page.getByLabel("New item")).toBeVisible();
  await expect(page.getByLabel("New item")).toBeEditable();
  await expect(page.getByRole("button", { name: "Add item" })).toBeVisible();
});

test("empty list page shows the empty-state message after loading", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.goto(`${baseUrl}/`);
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.getByTestId("nav-items").click();
  expect(await (await loaded).json()).toEqual([]);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("item")).toHaveCount(0);
});

test("first added entry hides the empty-state message without reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await openItemsPage(page);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  let reloaded = false;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) reloaded = true;
  });
  const res = await submitItem(page, "Walk apple");
  checkRequestPayload(res.request().postDataJSON(), { name: "Walk apple" });
  expect(res.status()).toBe(201);
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveText(["Walk apple"]);
  await expect(page.getByTestId("items-empty")).toBeHidden();
  const res2 = await submitItem(page, "Walk banana");
  checkRequestPayload(res2.request().postDataJSON(), { name: "Walk banana" });
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveText(["Walk apple", "Walk banana"]);
  await expect(page.getByTestId("items-empty")).toBeHidden();
  expect(reloaded).toBe(false);
});

test("whitespace-only name is refused and the empty-state message stays", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  await openItemsPage(page);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  const res = await submitItem(page, "   ");
  checkRequestPayload(res.request().postDataJSON(), { name: "   " });
  expect(res.status()).toBe(400);
  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is required");
  await expect(page.getByTestId("items-empty")).toBeVisible();
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("item")).toHaveCount(0);
  const stored = await request.get(`${baseUrl}/api/items`, { headers: apiHeaders() });
  expect(await stored.json()).toEqual([]);
});

test("all stored names are listed in order and the empty-state message is hidden", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  await addItemThroughApi(request, "Alpha");
  await addItemThroughApi(request, "<b>x</b> & é");
  await addItemThroughApi(request, "Gamma");
  await openItemsPage(page);
  const items = page.getByTestId("items-list").getByTestId("item");
  await expect(items).toHaveText(["Alpha", "<b>x</b> & é", "Gamma"]);
  await expect(page.getByTestId("items-empty")).toBeHidden();
});
