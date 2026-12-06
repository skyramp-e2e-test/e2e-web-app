// Items page: heading, add-item form, item list and the empty-list message.
// Drafted from a Skyramp walk of the sign-in / empty page / first item journey.
import { execFileSync } from "child_process";
import * as path from "path";
import { test as base, expect, type Page, type APIRequestContext } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";
const repoRoot = path.resolve(__dirname, "../../../..");
const NAME_PREFIX = "tb-items-";

// Every page these tests drive goes through the Skyramp page wrapper.
const test = base.extend({
  page: async ({ page }, use) => {
    await use(newSkyrampPlaywrightPage(page));
  },
});

// The empty-list cases empty the whole items table, so this file's tests run one after another.
test.describe.configure({ mode: "serial" });

function psql(sql: string): void {
  // The app has no delete API: items are removed in the database of the docker compose setup.
  execFileSync("docker", ["compose", "exec", "-T", "db", "psql", "-U", "app", "-d", "app", "-c", sql], {
    cwd: repoRoot,
    env: { ...process.env, COMPOSE_PROJECT_NAME: process.env.COMPOSE_PROJECT_NAME || "skyramp-e2e-web-app" },
    stdio: "pipe",
  });
}

const emptyItemsTable = () => psql("TRUNCATE items RESTART IDENTITY");
const deleteTestItems = () => psql(`DELETE FROM items WHERE name LIKE '${NAME_PREFIX}%'`);
const uniqueName = (label: string) => `${NAME_PREFIX}${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

async function listItems(request: APIRequestContext): Promise<{ id: number; name: string }[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

async function createItem(request: APIRequestContext, name: string): Promise<void> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  expect((await res.json()).name).toBe(name);
}

async function signIn(page: Page): Promise<void> {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
}

/** Opens /items and waits for the page's own GET /api/items to be answered. */
async function openItemsPage(page: Page): Promise<void> {
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  await loaded;
}

/** Fills New item and clicks Add item; returns once the POST and the list reload that follows are answered. */
async function addItemThroughForm(page: Page, name: string): Promise<void> {
  await page.getByLabel("New item").fill(name);
  const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  const reloaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
  await reloaded;
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test.afterEach(() => {
  deleteTestItems();
});

test("Pasted text AC2: level-1 heading of the Items page", async ({ page }) => {
  await openItemsPage(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Items");
});

test("Pasted text AC1: add-item form controls on the Items page", async ({ page }) => {
  await openItemsPage(page);
  await expect(page.getByLabel("New item")).toBeVisible();
  await expect(page.getByLabel("New item")).toBeEditable();
  await expect(page.getByRole("button", { name: "Add item" })).toBeVisible();
});

test("EWA-8 AC1 and Confluence page 1736705 AC2: empty-list message on an empty items table", async ({ page, request }) => {
  emptyItemsTable();
  expect(await listItems(request)).toEqual([]);
  await openItemsPage(page);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("item")).toHaveCount(0);
  await expect(page.getByTestId("items-list")).toBeEmpty();
});

test("EWA-8 AC2: empty-list message hidden after the first add through the form", async ({ page, request }) => {
  emptyItemsTable();
  expect(await listItems(request)).toEqual([]);
  await openItemsPage(page);
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("items-empty")).toBeVisible();

  const name = uniqueName("first");
  const navigations: string[] = [];
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) navigations.push(f.url()); });
  await addItemThroughForm(page, name);

  await expect(page.getByTestId("items-empty")).toBeHidden();
  await expect(page.getByTestId("item")).toHaveCount(1);
  await expect(page.getByTestId("item")).toHaveText(name);
  expect(navigations).toEqual([]);
});

test("EWA-8 AC2: empty-list message hidden on load and reload with stored items", async ({ page, request }) => {
  const name = uniqueName("existing");
  await createItem(request, name);

  await openItemsPage(page);
  await expect(page.getByTestId("item").filter({ hasText: name })).toHaveText(name);
  await expect(page.getByTestId("items-empty")).toBeHidden();

  await page.reload();
  await expect(page.getByTestId("item").filter({ hasText: name })).toHaveText(name);
  await expect(page.getByTestId("items-empty")).toBeHidden();
});

test("Confluence page 1736705 AC1: listed names match GET /api/items in order", async ({ page, request }) => {
  const first = uniqueName("list-a");
  const second = uniqueName("list-b");
  await createItem(request, first);
  await createItem(request, second);
  const names = (await listItems(request)).map((i) => i.name);
  expect(names).toContain(first);
  expect(names).toContain(second);

  await openItemsPage(page);
  // The API returns items in id order; the page shows one entry per item in that order.
  await expect(page.getByTestId("item")).toHaveCount(names.length);
  await expect(page.getByTestId("item")).toHaveText(names);
});

test("requirements.csv AC1: item added through the form is listed last, field cleared, no error", async ({ page }) => {
  await openItemsPage(page);
  const name = uniqueName("added");
  await addItemThroughForm(page, name);

  // The new item is the last one: the list is in id order.
  await expect(page.getByTestId("item").filter({ hasText: name })).toHaveText(name);
  await expect.poll(async () => (await page.getByTestId("item").allTextContents()).at(-1)).toBe(name);
  await expect(page.getByLabel("New item")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
});

test("journey: sign in, empty page, first item added, reload", async ({ browser }) => {
  const context = await browser.newContext();
  const page = newSkyrampPlaywrightPage(await context.newPage());
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  emptyItemsTable();
  const name = uniqueName("journey");

  try {
    await test.step("1. sign in", async () => {
      const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
      await page.goto(`${baseUrl}/login`);
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect.soft(page).toHaveURL(/\/items$/);
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await loaded;
    });

    await test.step("2. empty Items page", async () => {
      await expect.soft(page.getByRole("heading", { name: "Items", level: 1 })).toHaveText("Items");
      await expect.soft(page.getByLabel("New item")).toBeVisible();
      await expect.soft(page.getByRole("button", { name: "Add item" })).toBeVisible();
      await expect.soft(page.getByTestId("items-empty")).toBeVisible();
      await expect.soft(page.getByTestId("items-empty")).toHaveText("No items yet");
      await expect.soft(page.getByTestId("item")).toHaveCount(0);
    });

    await test.step("3. add the first item", async () => {
      await addItemThroughForm(page, name);
      await expect.soft(page.getByTestId("item")).toHaveCount(1);
      await expect.soft(page.getByTestId("item")).toHaveText(name);
      await expect.soft(page.getByTestId("items-empty")).toBeHidden();
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
    });

    await test.step("4. reload the page", async () => {
      await openItemsPage(page);
      await expect.soft(page.getByRole("heading", { name: "Items", level: 1 })).toHaveText("Items");
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await expect.soft(page.getByTestId("item")).toHaveCount(1);
      await expect.soft(page.getByTestId("item")).toHaveText(name);
      await expect.soft(page.getByTestId("items-empty")).toBeHidden();
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
    });
  } finally {
    await context.close();
  }
});
