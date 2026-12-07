// Cases for /items: heading and form controls, the empty-list message, and the list of entries.
import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { baseUrl, itemsLoaded, itemsView, pageTimeout } from "./items-view";

// Entries these tests create carry this prefix so .skyramp/cleanup/items-tests.sh can find them:
// the app has no delete endpoint.
const runId = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const uniqueName = (label: string) => `tb-items-${label}-${runId}`;

async function openItems(page: Page) {
  const loaded = itemsLoaded(page);
  await page.goto(`${baseUrl}/items`);
  await loaded;
}

async function createItem(request: APIRequestContext, name: string) {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
}

// The page reads its list from GET /api/items; this stubs that one response so the empty state
// does not depend on what other runs left in the shared table.
async function stubEmptyList(page: Page) {
  await page.route("**/api/items", (route) =>
    route.request().method() === "GET" ? route.fulfill({ status: 200, json: [] }) : route.continue(),
  );
}

test.describe("items view", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test("Pasted text AC1 and AC2: heading and form controls", async ({ page: rawPage }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const ui = itemsView(page);
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-items").click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(ui.heading).toHaveText("Items");
    await expect(page.getByRole("textbox", { name: "New item" })).toBeVisible();
    await expect(ui.newItem).toBeEditable();
    await expect(ui.addItem).toBeVisible();
  });

  test("EWA-8 AC1: empty list shows the empty-state message", async ({ page: rawPage }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const ui = itemsView(page);
    await stubEmptyList(page);
    await openItems(page);
    await expect(page.getByText("No items yet", { exact: true })).toBeVisible();
    await expect(ui.empty).toHaveText("No items yet");
    await expect(ui.items).toHaveCount(0);
  });

  test("EWA-8 AC2: first add hides the empty-state message without reload", async ({ page: rawPage }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const ui = itemsView(page);
    const name = uniqueName("first");
    // Empty until the item is added; after that the page's reload of the list reaches the real app.
    let added = false;
    await page.route("**/api/items", async (route) => {
      if (route.request().method() === "GET" && !added) return route.fulfill({ status: 200, json: [] });
      if (route.request().method() === "POST") added = true;
      return route.continue();
    });
    await openItems(page);
    await expect(ui.empty).toBeVisible();
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));

    await ui.newItem.fill(name);
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await ui.addItem.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });

    await expect(ui.itemNamed(name)).toHaveCount(1);
    await expect(ui.empty).toBeHidden();
    await expect(page.getByText("No items yet")).not.toBeVisible();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
  });

  test("EWA-8 AC2: load with stored entries hides the empty-state message", async ({ page: rawPage, request }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const ui = itemsView(page);
    const name = uniqueName("stored");
    await createItem(request, name);
    await openItems(page);
    await expect(ui.itemNamed(name)).toHaveCount(1);
    await expect(ui.empty).toBeHidden();
  });

  test("Confluence page 1736705 AC1: every stored name listed in API order", async ({ page: rawPage, request }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const ui = itemsView(page);
    const first = uniqueName("every-a");
    const second = uniqueName("every-b");
    await createItem(request, first);
    await createItem(request, second);
    await openItems(page);
    const apiNames = ((await (await request.get(`${baseUrl}/api/items`)).json()) as { name: string }[]).map((i) => i.name);
    expect(apiNames.slice(-2)).toEqual([first, second]);
    await expect(ui.items).toHaveText(apiNames);
    await expect(ui.items).toHaveCount(apiNames.length);
  });

  test("requirements.csv AC1: added name appended last and field cleared", async ({ page: rawPage }) => {
    const page = newSkyrampPlaywrightPage(rawPage);
    const ui = itemsView(page);
    const name = uniqueName("added");
    await openItems(page);
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
    await ui.newItem.fill(name);
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await ui.addItem.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    await expect.poll(async () => (await ui.items.allTextContents()).at(-1)).toBe(name);
    await expect(ui.itemNamed(name)).toHaveCount(1);
    await expect(ui.newItem).toHaveValue("");
    await expect(ui.error).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
  });
});
