// Items page empty-state message and add-item form (EWA-8 AC1/AC2, Confluence page 1736705 AC1,
// requirements.csv AC1, Pasted text AC1/AC2).
// Tests in this file run in order in one worker: the empty-page checks need the items table to hold nothing
// but what these tests made, and every test removes the items it made when it ends.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page, Response } from '@playwright/test';
import { Client } from 'pg';

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000');
// The app has no endpoint that deletes an item, so cleanup goes to its database (docker-compose.yml publishes it).
const databaseUrl = process.env.DATABASE_URL || 'postgres://app:app@localhost:5432/app';

const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const created: string[] = [];

/** A name unique to this run; the item it names is removed when the test ends. */
function uniqueName(label: string): string {
  const name = `${label} tbes-${runId}${created.length}`;
  created.push(name);
  return name;
}

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.setTimeout(60000);
  page.setDefaultTimeout(15000);
});

test.afterEach(async () => {
  if (created.length === 0) return;
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('DELETE FROM items WHERE name = ANY($1::text[])', [created.splice(0)]);
  } finally {
    await client.end();
  }
});

function itemsPage(page: Page) {
  return {
    heading: page.getByRole('heading', { level: 1 }),
    newItem: page.getByLabel('New item'),
    addItem: page.getByRole('button', { name: 'Add item' }),
    error: page.getByTestId('item-error'),
    empty: page.getByTestId('items-empty'),
    list: page.getByTestId('items-list'),
    items: page.getByTestId('items-list').getByTestId('item'),
  };
}

const isItemsGet = (r: Response) => r.url().endsWith('/api/items') && r.request().method() === 'GET';
const isItemsPost = (r: Response) => r.url().endsWith('/api/items') && r.request().method() === 'POST';

/** Opens /items and waits for the page's GET /api/items to answer. */
async function openItems(page: Page) {
  const loaded = page.waitForResponse(isItemsGet);
  await page.goto(`${baseUrl}/items`);
  await loaded;
  return itemsPage(page);
}

/** Fills New item and clicks Add item; returns the POST /api/items response after the request body is checked. */
async function addThroughForm(page: Page, value: string, expectedBody: Record<string, unknown>) {
  const ui = itemsPage(page);
  await ui.newItem.fill(value);
  const posted = page.waitForResponse(isItemsPost);
  await ui.addItem.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), expectedBody);
  return response;
}

async function createItem(page: Page, name: string) {
  const res = await page.request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
}

// ---- Stubbed list: independent of what the database holds ----

test('shows No items yet when GET /api/items answers an empty list (stubbed)', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.route('**/api/items', (route) => route.fulfill({ status: 200, json: [] }));
  const ui = await openItems(page);
  await expect(ui.empty).toBeVisible();
  await expect(ui.empty).toHaveText('No items yet');
  await expect(ui.items).toHaveCount(0);
});

test('keeps No items yet hidden when GET /api/items answers one item (stubbed)', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await page.route('**/api/items', (route) =>
    route.fulfill({ status: 200, json: [{ id: 1, name: 'Alpha', created_at: '2026-01-01T00:00:00Z' }] }));
  const ui = await openItems(page);
  await expect(ui.items).toHaveText(['Alpha']);
  await expect(ui.empty).toBeHidden();
});

test('hides No items yet once the first item is added, without a reload (stubbed)', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  let listed: object[] = [];
  await page.route('**/api/items', async (route) => {
    if (route.request().method() === 'POST') {
      listed = [{ id: 1, name: 'First', created_at: '2026-01-01T00:00:00Z' }];
      await route.fulfill({ status: 201, json: listed[0] });
    } else {
      await route.fulfill({ status: 200, json: listed });
    }
  });
  const ui = await openItems(page);
  await expect(ui.empty).toHaveText('No items yet');
  await expect(ui.empty).toBeVisible();
  let navigated = false;
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigated = true; });
  await addThroughForm(page, 'First', { name: 'First' });
  await expect(ui.items).toHaveText(['First']);
  await expect(ui.empty).toBeHidden();
  expect(navigated).toBe(false);
});

// ---- Page structure ----

test('Items page shows its add-item form controls', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = await openItems(page);
  await expect(ui.newItem).toBeVisible();
  await expect(ui.newItem).toBeEditable();
  await expect(ui.addItem).toBeVisible();
});

test('Items page main heading text', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = await openItems(page);
  await expect(ui.heading).toHaveText('Items');
});

// ---- Real app, empty items table (fresh app) ----

test('shows No items yet and no items on the Items page when there are no items', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = await openItems(page);
  await expect(ui.empty).toBeVisible();
  await expect(ui.empty).toHaveText('No items yet');
  await expect(ui.items).toHaveCount(0);
});

test('a whitespace-only name is refused and No items yet stays shown', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = await openItems(page);
  await expect(ui.empty).toBeVisible();
  const response = await addThroughForm(page, '   ', { name: '   ' });
  expect(response.status()).toBe(400);
  await expect(ui.error).toBeVisible();
  await expect(ui.error).toHaveText('name is required');
  await expect(ui.empty).toBeVisible();
  await expect(ui.empty).toHaveText('No items yet');
  await expect(ui.items).toHaveCount(0);
});

test('adding the first item lists it and hides No items yet without a reload', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = await openItems(page);
  await expect(ui.empty).toBeVisible();
  await expect(ui.empty).toHaveText('No items yet');
  let navigated = false;
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigated = true; });
  const name = uniqueName('First item');
  const response = await addThroughForm(page, name, { name });
  expect(response.status()).toBe(201);
  await expect(ui.items).toHaveText([name]);
  await expect(ui.empty).toBeHidden();
  expect(navigated).toBe(false);
});

// ---- Journeys (real app, through the UI) ----

test('first-time visitor opens the empty Items page and adds the first item', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  const first = uniqueName('First item');

  await test.step('1. opens the home page and clicks Items in the navigation', async () => {
    await page.goto(`${baseUrl}/`);
    const loaded = page.waitForResponse(isItemsGet);
    await page.getByTestId('nav-items').click();
    await loaded;
    await expect.soft(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByRole('heading', { name: 'Items', level: 1 })).toHaveText('Items');
  });

  await test.step('2. sees the form, the empty-state message and an empty list', async () => {
    await expect.soft(ui.newItem).toBeVisible();
    await expect.soft(ui.addItem).toBeVisible();
    await expect.soft(ui.empty).toBeVisible();
    await expect.soft(ui.empty).toHaveText('No items yet');
    await expect.soft(ui.items).toHaveCount(0);
  });

  await test.step('3. a name of only spaces is refused and the message stays', async () => {
    const response = await addThroughForm(page, '   ', { name: '   ' });
    expect.soft(response.status()).toBe(400);
    await expect.soft(ui.error).toHaveText('name is required');
    await expect.soft(ui.error).toBeVisible();
    await expect.soft(ui.empty).toBeVisible();
    await expect.soft(ui.items).toHaveCount(0);
  });

  await test.step('4. adds First item; it is listed and the message, error and field clear', async () => {
    const response = await addThroughForm(page, first, { name: first });
    expect.soft(response.status()).toBe(201);
    await expect.soft(ui.items).toHaveText([first]);
    await expect.soft(page.locator('[data-testid=items-empty]:visible')).toHaveCount(0);
    await expect.soft(page.locator('[data-testid=item-error]:visible')).toHaveCount(0);
    await expect.soft(ui.newItem).toHaveValue('');
  });

  await test.step('5. after a reload First item is still the only item and the message stays hidden', async () => {
    await openItems(page);
    await expect(page.getByRole('heading', { name: 'Items', level: 1 })).toHaveText('Items');
    await expect(ui.items).toHaveText([first]);
    await expect(ui.empty).toBeHidden();
    await expect(ui.error).toBeHidden();
    await expect(ui.newItem).toHaveValue('');
  });
});

test('visitor with items already listed adds another one', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  const first = uniqueName('First item');
  const second = uniqueName('Second item');
  await createItem(page, first);
  const mine = ui.items.filter({ hasText: new RegExp(`tbes-${runId}`) });
  let before: string[] = [];

  await test.step('1. opens the home page and clicks Items in the navigation', async () => {
    await page.goto(`${baseUrl}/`);
    const loaded = page.waitForResponse(isItemsGet);
    await page.getByTestId('nav-items').click();
    await loaded;
    await expect.soft(page.getByRole('heading', { name: 'Items', level: 1 })).toHaveText('Items');
  });

  await test.step('2. sees the existing items listed and no empty-state message', async () => {
    await expect.soft(mine).toHaveText([first]);
    await expect.soft(page.locator('[data-testid=items-empty]:visible')).toHaveCount(0);
    before = await ui.items.allTextContents();
  });

  await test.step('3. adds Second item; it is the last entry and the field clears', async () => {
    const response = await addThroughForm(page, second, { name: second });
    expect.soft(response.status()).toBe(201);
    await expect.soft(ui.items).toHaveText([...before, second]);
    await expect.soft(mine).toHaveText([first, second]);
    await expect.soft(ui.newItem).toHaveValue('');
    await expect.soft(ui.empty).toBeHidden();
    await expect.soft(ui.error).toBeHidden();
  });

  await test.step('4. after a reload the same items are listed in the same order', async () => {
    await openItems(page);
    await expect(mine).toHaveText([first, second]);
    await expect(ui.items).toHaveText([...before, second]);
    await expect(ui.empty).toBeHidden();
    await expect(ui.error).toBeHidden();
    await expect(ui.newItem).toHaveValue('');
  });
});

// ---- Real app, items exist ----

test('No items yet stays hidden when at least one item exists, also after a reload', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = uniqueName('Existing item');
  await createItem(page, name);
  const ui = await openItems(page);
  await expect(ui.items.filter({ hasText: name })).toHaveText([name]);
  await expect(ui.empty).toBeHidden();
  await openItems(page);
  await expect(ui.items.filter({ hasText: name })).toHaveText([name]);
  await expect(ui.empty).toBeHidden();
});

test('lists every item GET /api/items returns, by name, in the order it returns them', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const a = uniqueName('Listed A');
  const b = uniqueName('Listed B');
  await createItem(page, a);
  await createItem(page, b);
  const apiItems: { name: string }[] = await (await page.request.get(`${baseUrl}/api/items`)).json();
  const apiNames = apiItems.map((item) => item.name);
  expect(apiNames.indexOf(a)).toBeLessThan(apiNames.indexOf(b));
  expect(apiNames.indexOf(a)).toBeGreaterThanOrEqual(0);
  const ui = await openItems(page);
  await expect(ui.items).toHaveText(apiNames);
  await expect(ui.empty).toBeHidden();
});

test('Add item appends the new name after earlier items, clears the field and shows no error', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const earlier = uniqueName('Earlier item');
  await createItem(page, earlier);
  const ui = await openItems(page);
  await expect(ui.items.filter({ hasText: earlier })).toHaveText([earlier]);
  const before = await ui.items.allTextContents();
  let navigated = false;
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigated = true; });
  const name = uniqueName('Added item');
  const response = await addThroughForm(page, name, { name });
  expect(response.status()).toBe(201);
  await expect(ui.items).toHaveText([...before, name]);
  await expect(ui.items.filter({ hasText: name })).toHaveText([name]);
  await expect(ui.newItem).toHaveValue('');
  await expect(ui.error).toBeHidden();
  await expect(ui.empty).toBeHidden();
  expect(navigated).toBe(false);
});
