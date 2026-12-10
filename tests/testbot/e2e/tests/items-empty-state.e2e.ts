// Items page empty-state message (EWA-8 AC1, AC2) and adding an item (requirements.csv AC1).
// Drafted from a Skyramp walk of the Items page, then strengthened.
//
// The app keeps one global items list and has no API to delete an item, so the tests that need
// "no items" empty the items table through the compose database, and every test removes the
// items it added the same way. The tests in this file run one after another (the package's
// config does not set fullyParallel), so none of them sees another's items mid-check.
import { execFileSync } from "child_process";
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: these tests need it in the environment`);
  return value;
}

const baseUrl = requiredEnv("SKYRAMP_TEST_BASE_URL").replace(/\/$/, "");
// Docker Compose project the app's database runs in (.skyramp/sut/setup.sh starts it as e2e-web-app).
const composeProject = process.env.E2E_WEB_APP_COMPOSE_PROJECT || "e2e-web-app";

function sql(statement: string): void {
  execFileSync(
    "docker",
    ["compose", "-p", composeProject, "exec", "-T", "db", "psql", "-U", "app", "-d", "app", "-v", "ON_ERROR_STOP=1", "-c", statement],
    { stdio: "pipe" },
  );
}

const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

function deleteAllItems(): void {
  sql("DELETE FROM items");
}

function deleteItemsNamed(names: string[]): void {
  if (names.length) sql(`DELETE FROM items WHERE name IN (${names.map(quote).join(", ")})`);
}

const runTag = `tb-e2e-${Date.now()}`;

async function signIn(page: Page): Promise<void> {
  const username = requiredEnv("SKYRAMP_UI_USERNAME");
  const password = requiredEnv("SKYRAMP_UI_PASSWORD");
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
}

/** Opens /items and waits for its GET /api/items to come back. */
async function openItems(page: Page): Promise<void> {
  const loaded = page.waitForResponse((r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "GET");
  await page.goto(`${baseUrl}/items`);
  await loaded;
}

/** Fills New item, clicks Add item and returns the POST /api/items it sent. */
async function addItem(page: Page, name: string) {
  await page.getByLabel("New item").fill(name);
  const posted = page.waitForResponse((r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "POST");
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response;
}

let created: string[] = [];

test.beforeEach(async ({ page }) => {
  created = [];
  page.setDefaultTimeout(15000);
});

test.afterEach(() => {
  deleteItemsNamed(created);
});

test("a signed-in user sees no items yet, has a blank name refused, then adds a first and a second item", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  deleteAllItems();
  created = ["First item", "Second item"];
  const username = requiredEnv("SKYRAMP_UI_USERNAME");
  const status = page.getByTestId("user-status");
  const empty = page.getByTestId("items-empty");
  const items = page.getByTestId("item");
  const error = page.getByTestId("item-error");
  const input = page.getByLabel("New item");

  await test.step("1. sign in from /login and land on /items", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(requiredEnv("SKYRAMP_UI_PASSWORD"));
    const loaded = page.waitForResponse((r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "GET");
    await page.getByRole("button", { name: "Sign in" }).click();
    await loaded;
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(status).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. with no items the page says No items yet and the list is empty", async () => {
    await expect.soft(empty).toBeVisible();
    await expect.soft(empty).toHaveText("No items yet");
    await expect.soft(items).toHaveCount(0);
  });

  await test.step("3. a name of only spaces is refused and No items yet stays", async () => {
    const response = await addItem(page, "   ");
    expect.soft(response.status()).toBe(400);
    await expect.soft(error).toBeVisible();
    await expect.soft(error).toHaveText("name is required");
    await expect.soft(empty).toBeVisible();
    await expect.soft(empty).toHaveText("No items yet");
    await expect.soft(items).toHaveCount(0);
  });

  await test.step("4. adding First item hides No items yet without a reload", async () => {
    const response = await addItem(page, "First item");
    expect.soft(response.status()).toBe(201);
    await expect.soft(empty).toBeHidden();
    await expect.soft(items).toHaveText(["First item"]);
    await expect.soft(error).toBeHidden();
    await expect.soft(input).toHaveValue("");
  });

  await test.step("5. after a reload First item is still listed and No items yet stays hidden", async () => {
    const loaded = page.waitForResponse((r) => r.url() === `${baseUrl}/api/items` && r.request().method() === "GET");
    await page.reload();
    await loaded;
    await expect.soft(empty).toBeHidden();
    await expect.soft(items).toHaveText(["First item"]);
    await expect.soft(status).toHaveText(`Signed in as ${username}`);
  });

  await test.step("6. adding Second item lists it after First item", async () => {
    const response = await addItem(page, "Second item");
    expect.soft(response.status()).toBe(201);
    await expect.soft(items).toHaveText(["First item", "Second item"]);
    await expect.soft(empty).toBeHidden();
    await expect.soft(error).toBeHidden();
    await expect.soft(input).toHaveValue("");
    await expect.soft(status).toHaveText(`Signed in as ${username}`);
  });
});

test("shows No items yet and an empty list when there are no items", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  deleteAllItems();
  await signIn(page);
  await openItems(page);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveCount(0);
});

test("shows No items yet when the items API answers an empty list", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.route(`${baseUrl}/api/items`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ status: 200, contentType: "application/json", body: "[]" })
      : route.continue(),
  );
  await openItems(page);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveCount(0);
});

test("keeps No items yet shown when a name of only spaces is refused", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  deleteAllItems();
  await signIn(page);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  const response = await addItem(page, "   ");
  expect(response.status()).toBe(400);
  await expect(page.getByTestId("item-error")).toBeVisible();
  await expect(page.getByTestId("item-error")).toHaveText("name is required");
  await expect(page.getByTestId("items-empty")).toBeVisible();
  await expect(page.getByTestId("items-empty")).toHaveText("No items yet");
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveCount(0);
  const stored = await request.get(`${baseUrl}/api/items`);
  expect(await stored.json()).toEqual([]);
});

test("hides No items yet as soon as the first item is added, without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  deleteAllItems();
  const name = `First item ${runTag}`;
  created = [name];
  await signIn(page);
  await expect(page.getByTestId("items-empty")).toBeVisible();
  const response = await addItem(page, name);
  expect(response.status()).toBe(201);
  await expect(page.getByTestId("items-empty")).toBeHidden();
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveText([name]);
});

test("does not show No items yet when items already exist", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Seed item ${runTag}`;
  created = [name];
  const seeded = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(seeded.status()).toBe(201);
  await signIn(page);
  await openItems(page);
  const apiNames = ((await (await request.get(`${baseUrl}/api/items`)).json()) as { name: string }[]).map((i) => i.name);
  expect(apiNames).toContain(name);
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveText(apiNames);
  await expect(page.getByTestId("items-empty")).toBeHidden();
});

test("hides No items yet when the items API answers one item", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.route(`${baseUrl}/api/items`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([{ id: 1, name: "Only item", created_at: "2026-01-01T00:00:00Z" }]),
        })
      : route.continue(),
  );
  await openItems(page);
  await expect(page.getByTestId("items-list").getByTestId("item")).toHaveText(["Only item"]);
  await expect(page.getByTestId("items-empty")).toBeHidden();
});

test("adds the name submitted with Add item to the end of the list, after the items already there", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const earlier = `Earlier item ${runTag}`;
  const name = `Desk Lamp ${runTag}`;
  created = [earlier, name];
  expect((await request.post(`${baseUrl}/api/items`, { data: { name: earlier } })).status()).toBe(201);
  await signIn(page);
  await openItems(page);
  const list = page.getByTestId("items-list").getByTestId("item");
  await expect(list.filter({ hasText: earlier })).toHaveCount(1);
  const before = await list.allTextContents();
  const response = await addItem(page, name);
  expect(response.status()).toBe(201);
  await expect(list).toHaveText([...before, name]);
  await expect(page.getByLabel("New item")).toHaveValue("");
  await expect(page.getByTestId("item-error")).toBeHidden();
  await openItems(page);
  await expect(list).toHaveText([...before, name]);
});
