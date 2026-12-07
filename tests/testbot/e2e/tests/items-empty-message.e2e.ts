// Items page empty-state message (EWA-8 AC1, AC2), independent of what the database holds:
// GET /api/items is answered in the browser, so these tests add no data to the app.
import type { Page, Route } from '@playwright/test';
import { test, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { baseUrl, isItemsApi, itemsPage, submitItem, type Item } from '../items-page';

const pageTimeout = 15000;

/** Answers GET /api/items with what `body()` returns; other requests go on to the next handler, else the app. */
async function stubItemsList(page: Page, body: () => Item[]) {
  await page.route(
    (url) => isItemsApi(url.toString()),
    async (route: Route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body()) });
      } else {
        await route.fallback();
      }
    },
  );
}

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test('shows a visible "No items yet" message and an empty list when there are no items', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  await stubItemsList(page, () => []);
  await page.goto(`${baseUrl}/items`);
  await expect(ui.list).toBeAttached();
  await expect(ui.empty).toBeVisible();
  await expect(ui.empty).toHaveText('No items yet');
  await expect(ui.entries).toHaveCount(0);
});

test('keeps "No items yet" shown when an all-spaces name is refused', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  await stubItemsList(page, () => []);
  await page.goto(`${baseUrl}/items`);
  await expect(ui.empty).toBeVisible();

  const response = await submitItem(page, '   ');
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: 'name is required' });
  await expect(ui.error).toBeVisible();
  await expect(ui.error).toContainText('name is required');
  await expect(ui.entries).toHaveCount(0);
  await expect(ui.empty).toBeVisible();
  await expect(ui.empty).toHaveText('No items yet');
});

test('hides "No items yet" from the start when an item is listed', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  await stubItemsList(page, () => [{ id: 1, name: 'Only item', created_at: '2026-01-01T00:00:00Z' }]);
  await page.goto(`${baseUrl}/items`);
  await expect(ui.entries).toHaveCount(1);
  await expect(ui.entries).toHaveText(['Only item']);
  await expect(ui.empty).toBeHidden();
});

test('adding the first item hides "No items yet" without a reload, and it stays hidden after one', async ({
  page,
}) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  const name = 'First item';
  const created: Item = { id: 1, name, created_at: '2026-01-01T00:00:00Z' };
  // The list is empty until the item is posted; the post itself is answered in the browser too, so nothing is stored.
  let stored: Item[] = [];
  await page.route(
    (url) => isItemsApi(url.toString()),
    async (route: Route) => {
      if (route.request().method() === 'POST') {
        stored = [created];
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(created) });
      } else {
        await route.fallback();
      }
    },
  );
  await stubItemsList(page, () => stored);
  await page.goto(`${baseUrl}/items`);
  await expect(ui.empty).toBeVisible();
  await expect(ui.entries).toHaveCount(0);

  await test.step('adds the item without a reload', async () => {
    const response = await submitItem(page, name);
    expect(response.status()).toBe(201);
    await expect(ui.entries).toHaveText([name]);
    await expect(ui.empty).toBeHidden();
  });

  await test.step('reloads the page', async () => {
    await page.reload();
    await expect(ui.entries).toHaveText([name]);
    await expect(ui.empty).toBeHidden();
  });
});
