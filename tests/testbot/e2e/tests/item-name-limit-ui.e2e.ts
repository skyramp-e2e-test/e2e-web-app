// Started from a Skyramp walk of the Items page (skyramp generate ui rest, playwright/typescript) and
// fitted to EWA-10: the add-item form refuses names over 60 characters and lists names of 60 or fewer.
// The app has no route to delete items, so the items these tests add stay; each name is unique to
// the run and starts with "e10-".
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page, Response } from '@playwright/test';
import { itemNameOfLength } from '../item-names';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

test.use({
  viewport: { width: 1280, height: 900 },
});

function itemsPage(page: Page) {
  const list = page.getByTestId('items-list');
  return {
    input: page.getByTestId('item-name-input'),
    submit: page.getByTestId('add-item-submit'),
    error: page.getByTestId('item-error'),
    list,
    itemNamed: (name: string) => list.getByTestId('item').getByText(name, { exact: true }),
  };
}

const isItemsList = (r: Response) => r.url().endsWith('/api/items') && r.request().method() === 'GET';
const isItemPost = (r: Response) => r.url().endsWith('/api/items') && r.request().method() === 'POST';

async function openItemsPage(page: Page) {
  const listed = page.waitForResponse(isItemsList);
  await page.goto(`${baseUrl}/items`);
  await listed;
}

// Types the name, clicks Add item, and checks the request the form sent.
async function submitName(page: Page, name: string) {
  const items = itemsPage(page);
  await items.input.fill(name);
  const posted = page.waitForResponse(isItemPost);
  await items.submit.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response;
}

async function reloadItemsPage(page: Page) {
  const listed = page.waitForResponse(isItemsList);
  await page.reload();
  await listed;
}

test.describe('Items page item name limit (EWA-10)', () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test('a name longer than 60 characters shows the 60-character limit and is not listed', async ({ page }) => {
    test.setTimeout(60000);
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);
    const name = itemNameOfLength(61);
    await openItemsPage(page);
    await submitName(page, name);
    await expect(items.error).toBeVisible();
    await expect(items.error).toHaveText(/\b60 characters\b/);
    await expect(items.input).toHaveValue(name);
    await reloadItemsPage(page);
    await expect(items.itemNamed(name)).toHaveCount(0);
  });

  test('a 70-character name is refused and not listed after a reload', async ({ page }) => {
    test.setTimeout(60000);
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);
    const name = itemNameOfLength(70);
    await openItemsPage(page);
    await submitName(page, name);
    await expect(items.error).toBeVisible();
    await expect(items.itemNamed(name)).toHaveCount(0);
    await reloadItemsPage(page);
    await expect(items.itemNamed(name)).toHaveCount(0);
  });

  test('a 60-character name is listed without a reload and stays after one', async ({ page }) => {
    test.setTimeout(60000);
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);
    const name = itemNameOfLength(60);
    await openItemsPage(page);
    const response = await submitName(page, name);
    expect(response.status()).toBe(201);
    await expect(items.itemNamed(name)).toHaveCount(1);
    await expect(items.itemNamed(name)).toHaveText(name);
    await expect(items.error).toBeHidden();
    await expect(items.input).toHaveValue('');
    await reloadItemsPage(page);
    await expect(items.itemNamed(name)).toHaveCount(1);
  });

  test('user adds a 60-character item and is refused for longer names', async ({ page }) => {
    test.setTimeout(90000);
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);
    const name60 = itemNameOfLength(60);
    const name61 = itemNameOfLength(61);
    const name70 = itemNameOfLength(70);

    await test.step('1. open the Items page from the navigation', async () => {
      await page.goto(`${baseUrl}/`);
      const listed = page.waitForResponse(isItemsList);
      await page.getByTestId('nav-items').click();
      await listed;
      await expect(page).toHaveURL(/\/items$/);
      await expect(page.getByRole('heading', { name: 'Items' })).toBeVisible();
      await expect(page.getByTestId('add-item-form')).toBeVisible();
      await expect(page.getByLabel('New item')).toBeVisible();
    });

    await test.step('2. add a 60-character name', async () => {
      await submitName(page, name60);
      await expect.soft(items.itemNamed(name60)).toHaveCount(1);
      await expect.soft(items.error).toBeHidden();
      await expect.soft(items.input).toHaveValue('');
    });

    await test.step('3. a 61-character name is refused with the 60-character limit', async () => {
      await submitName(page, name61);
      await expect.soft(items.error).toBeVisible();
      await expect.soft(items.error).toHaveText(/\b60 characters\b/);
      await expect.soft(items.itemNamed(name61)).toHaveCount(0);
    });

    await test.step('4. a 70-character name is refused and not listed after a reload', async () => {
      await submitName(page, name70);
      await expect.soft(items.error).toBeVisible();
      await reloadItemsPage(page);
      await expect.soft(items.itemNamed(name70)).toHaveCount(0);
      await expect.soft(items.itemNamed(name61)).toHaveCount(0);
      await expect(items.itemNamed(name60)).toHaveCount(1);
    });
  });
});
