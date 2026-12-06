// Items page empty state (EWA-8 AC1, AC2) and adding an item (requirements.csv AC1).
// Drafted from a Skyramp walk of the Items page, then strengthened.
import type { APIRequestContext, Page } from '@playwright/test';
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
const EMPTY_TEXT = 'No items yet';

// The app has no delete endpoint, so names carry this prefix for .skyramp-side cleanup to find them.
function uniqueName(tag: string): string {
  return `tb-empty-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

type Item = { id: number; name: string; created_at: string };

async function apiItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

// Answer GET /api/items with `body`; every other method (the POST of an add) reaches the real server.
async function stubItemsGet(page: Page, body: unknown, times?: number): Promise<void> {
  await page.route(
    '**/api/items',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    },
    times ? { times } : undefined,
  );
}

// The page's first load sees no items: the real list when the app is fresh, otherwise that one GET answered with [].
async function firstLoadEmpty(page: Page, request: APIRequestContext): Promise<boolean> {
  const existing = await apiItems(request);
  if (existing.length === 0) return false;
  await stubItemsGet(page, [], 1);
  return true;
}

function waitForItemsGet(page: Page) {
  return page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'GET');
}

function waitForItemsPost(page: Page) {
  return page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
}

const items = (page: Page) => page.getByTestId('item');
const emptyMessage = (page: Page) => page.getByTestId('items-empty');
const visibleEmptyMessage = (page: Page) => page.locator('[data-testid=items-empty]:visible');
const itemError = (page: Page) => page.getByTestId('item-error');
const nameInput = (page: Page) => page.getByLabel('New item');
const addButton = (page: Page) => page.getByRole('button', { name: 'Add item' });

async function openItems(page: Page): Promise<void> {
  const loaded = waitForItemsGet(page);
  await page.goto(`${baseUrl}/items`);
  await loaded;
}

test.beforeEach(async ({ page }, testInfo) => {
  page.setDefaultTimeout(10000);
  testInfo.setTimeout(60000);
});

test.describe('Items journey', () => {
  test('open Items with no items, try a blank name, then add the first item', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName('walk');
    // Runs first in this file, on a fresh app (no items), against the real app with no stubs.
    await test.step('1. open Home and click Items in the nav', async () => {
      await page.goto(`${baseUrl}/`);
      const loaded = waitForItemsGet(page);
      await page.getByTestId('nav-items').click();
      await loaded;
      await expect.soft(page.getByRole('heading', { name: 'Items' })).toBeVisible();
      await expect.soft(emptyMessage(page)).toBeVisible();
      await expect.soft(emptyMessage(page)).toHaveText(EMPTY_TEXT);
      await expect.soft(items(page)).toHaveCount(0);
    });

    await test.step('2. submit a name of three spaces', async () => {
      await nameInput(page).fill('   ');
      const posted = waitForItemsPost(page);
      await addButton(page).click();
      const response = await posted;
      checkRequestPayload(response.request().postDataJSON(), { name: '   ' });
      expect.soft(response.status()).toBe(400);
      await expect.soft(itemError(page)).toBeVisible();
      await expect.soft(itemError(page)).toHaveText('name is required');
      await expect.soft(emptyMessage(page)).toBeVisible();
      await expect.soft(emptyMessage(page)).toHaveText(EMPTY_TEXT);
      await expect.soft(items(page)).toHaveCount(0);
    });

    let afterAdd: string[] = [];
    await test.step('3. add the first item', async () => {
      await nameInput(page).fill(name);
      const posted = waitForItemsPost(page);
      const reloaded = waitForItemsGet(page);
      await addButton(page).click();
      const response = await posted;
      checkRequestPayload(response.request().postDataJSON(), { name });
      expect.soft(response.status()).toBe(201);
      afterAdd = ((await (await reloaded).json()) as Item[]).map((i) => i.name);
      expect.soft(afterAdd.at(-1)).toBe(name);
      await expect.soft(items(page)).toHaveText(afterAdd);
      await expect.soft(items(page)).toHaveText([name]);
      await expect.soft(items(page).filter({ hasText: name })).toHaveText([name]);
      await expect.soft(visibleEmptyMessage(page)).toHaveCount(0);
      await expect.soft(itemError(page)).toBeHidden();
      await expect.soft(nameInput(page)).toHaveValue('');
    });

    await test.step('4. reload the Items page', async () => {
      const reloaded = waitForItemsGet(page);
      await page.reload();
      const listed = ((await (await reloaded).json()) as Item[]).map((i) => i.name);
      await expect.soft(items(page)).toHaveText(listed);
      await expect.soft(items(page)).toHaveText([name]);
      await expect.soft(items(page).filter({ hasText: name })).toHaveText([name]);
      await expect.soft(visibleEmptyMessage(page)).toHaveCount(0);
      await expect.soft(itemError(page)).toBeHidden();
      await expect.soft(nameInput(page)).toHaveValue('');
      const stored = (await apiItems(request)).map((i) => i.name);
      expect.soft(stored).toEqual([name]);
    });
  });
});

test.describe('Items page empty state', () => {
  test('opening Items from the nav with no items shows No items yet and lists nothing', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    await firstLoadEmpty(page, request);
    await page.goto(`${baseUrl}/`);
    const loaded = waitForItemsGet(page);
    await page.getByTestId('nav-items').click();
    await loaded;
    await expect(page).toHaveURL(/\/items$/);
    await expect(emptyMessage(page)).toBeVisible();
    await expect(emptyMessage(page)).toHaveText(EMPTY_TEXT);
    await expect(items(page)).toHaveCount(0);
  });

  test('an empty list from the items API shows No items yet', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await stubItemsGet(page, []);
    await openItems(page);
    await expect(emptyMessage(page)).toBeVisible();
    await expect(emptyMessage(page)).toHaveText(EMPTY_TEXT);
    await expect(items(page)).toHaveCount(0);
  });

  test('a refused blank-name add keeps No items yet shown and stores nothing', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const before = await apiItems(request);
    await firstLoadEmpty(page, request);
    await openItems(page);
    await expect(emptyMessage(page)).toHaveText(EMPTY_TEXT);

    await nameInput(page).fill('   ');
    const posted = waitForItemsPost(page);
    await addButton(page).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name: '   ' });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: 'name is required' });

    await expect(itemError(page)).toBeVisible();
    await expect(itemError(page)).toHaveText('name is required');
    await expect(emptyMessage(page)).toBeVisible();
    await expect(emptyMessage(page)).toHaveText(EMPTY_TEXT);
    await expect(items(page)).toHaveCount(0);
    // Nothing was stored by the refused add.
    expect((await apiItems(request)).map((i) => i.name)).toEqual(before.map((i) => i.name));
  });

  test('a refused add on a stubbed empty list keeps No items yet shown', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await stubItemsGet(page, []);
    await openItems(page);
    await nameInput(page).fill('   ');
    const posted = waitForItemsPost(page);
    await addButton(page).click();
    checkRequestPayload((await posted).request().postDataJSON(), { name: '   ' });
    await expect(itemError(page)).toBeVisible();
    await expect(itemError(page)).toContainText('name is required');
    await expect(emptyMessage(page)).toBeVisible();
    await expect(emptyMessage(page)).toHaveText(EMPTY_TEXT);
    await expect(items(page)).toHaveCount(0);
  });

  test('adding the first item hides No items yet without a reload', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName('first');
    await firstLoadEmpty(page, request);
    await openItems(page);
    await expect(emptyMessage(page)).toHaveText(EMPTY_TEXT);

    await nameInput(page).fill(name);
    const posted = waitForItemsPost(page);
    const reloaded = waitForItemsGet(page);
    await addButton(page).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    const listed: Item[] = await (await reloaded).json();

    await expect(items(page).filter({ hasText: name })).toHaveText([name]);
    // The page lists exactly what its reload of the items API returned, ending with the new item.
    await expect(items(page)).toHaveText(listed.map((i) => i.name));
    expect(listed.map((i) => i.name).at(-1)).toBe(name);
    await expect(visibleEmptyMessage(page)).toHaveCount(0);
    await expect(itemError(page)).toBeHidden();
    await expect(nameInput(page)).toHaveValue('');
  });

  test('loading Items with an existing item does not show No items yet', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName('existing');
    await openItems(page);
    await nameInput(page).fill(name);
    const posted = waitForItemsPost(page);
    await addButton(page).click();
    expect((await posted).status()).toBe(201);
    await expect(items(page).filter({ hasText: name })).toHaveText([name]);

    const reloaded = waitForItemsGet(page);
    await page.goto(`${baseUrl}/items`);
    const listed: Item[] = await (await reloaded).json();
    await expect(items(page).filter({ hasText: name })).toHaveText([name]);
    await expect(items(page)).toHaveText(listed.map((i) => i.name));
    await expect(emptyMessage(page)).toBeHidden();
    expect((await apiItems(request)).filter((i) => i.name === name)).toHaveLength(1);
  });

  test('a stubbed list with one item shows the item and hides No items yet', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await stubItemsGet(page, [{ id: 1, name: 'Stub item', created_at: '2026-01-01T00:00:00Z' }]);
    await openItems(page);
    await expect(items(page)).toHaveText(['Stub item']);
    await expect(emptyMessage(page)).toBeHidden();
  });
});

test.describe('Adding an item', () => {
  test('an item added with Add item is listed by name and still listed after a reload', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName('add');
    await openItems(page);
    await nameInput(page).fill(name);
    const posted = waitForItemsPost(page);
    await addButton(page).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(name);
    await expect(items(page).filter({ hasText: name })).toHaveText([name]);

    await openItems(page);
    await expect(items(page).filter({ hasText: name })).toHaveText([name]);
    expect((await apiItems(request)).filter((i) => i.name === name).map((i) => i.name)).toEqual([name]);
  });
});
