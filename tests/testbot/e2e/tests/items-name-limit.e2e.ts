// Items page and the item name limit (EWA-10 AC1, AC2). Started from a Skyramp walk of the Items page.
// The app has no route to delete an item: the items these tests make carry "tbnl-ui-" in their name
// so they can be found and removed afterwards.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';
import { NAME_LIMIT, STATES_LIMIT, uniqueName } from '../support/item-names';

const pageTimeout = 15000;
const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
const PREFIX = 'tbnl-ui-';

test.use({ viewport: { width: 1280, height: 900 } });

function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in to the Items page');
  }
  return { username, password };
}

/** The Items page's elements, found by their test ids. */
function itemsPage(page: Page) {
  return {
    userStatus: page.getByTestId('user-status'),
    nameInput: page.getByTestId('item-name-input'),
    submit: page.getByTestId('add-item-submit'),
    error: page.getByTestId('item-error'),
    /** The list entries whose whole text is `name`. */
    itemNamed: (name: string) => page.getByTestId('items-list').getByTestId('item').filter({ hasText: new RegExp(`^${name}$`) }),
  };
}

async function signIn(page: Page) {
  const { username, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByTestId('email-input').fill(username);
  await page.getByTestId('password-input').fill(password);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(itemsPage(page).userStatus).toHaveText(`Signed in as ${username}`);
}

/** Types `name`, clicks Add item and checks the request the page sent; returns the POST's status. */
async function addItem(page: Page, name: string): Promise<number> {
  const items = itemsPage(page);
  await items.nameInput.fill(name);
  const responsePromise = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
  await items.submit.click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response.status();
}

/** Reloads the Items page and waits until it has listed the items again. */
async function reloadItems(page: Page) {
  const listed = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'GET');
  await page.reload();
  await listed;
}

test.describe('Items page name limit', () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  // EWA-10 AC1 (R1d)
  test('shows the 60-character limit and does not list a 61-character name', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);
    const name = uniqueName(PREFIX, 'r61', NAME_LIMIT + 1);
    await signIn(page);

    await addItem(page, name);
    await expect(items.error).toBeVisible();
    await expect(items.error).toHaveText(STATES_LIMIT);
    await expect(items.nameInput).toHaveValue(name);
    await expect(items.itemNamed(name)).toHaveCount(0);

    await reloadItems(page);
    await expect(items.itemNamed(name)).toHaveCount(0);
  });

  // EWA-10 AC2 (R2e)
  test('lists a 60-character name without a reload', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);
    const name = uniqueName(PREFIX, 'a60', NAME_LIMIT);
    await signIn(page);

    expect(await addItem(page, name)).toBe(201);
    await expect(items.itemNamed(name)).toHaveCount(1);
    await expect(items.itemNamed(name)).toBeVisible();
    await expect(items.error).toBeHidden();
    await expect(items.nameInput).toHaveValue('');
  });

  // Journey: add items with names at and over the limit (EWA-10 AC1, AC2)
  test('adds items with names at and over the limit on the Items page', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = itemsPage(page);
    const tooLong = uniqueName(PREFIX, 'j61', NAME_LIMIT + 1);
    const atLimit = uniqueName(PREFIX, 'j60', NAME_LIMIT);

    await test.step('1. sign in and land on the Items page', async () => {
      await signIn(page);
    });

    await test.step('2. add a 61-character name: refused with the limit stated', async () => {
      await addItem(page, tooLong);
      await expect.soft(items.error).toBeVisible();
      await expect.soft(items.error).toHaveText(STATES_LIMIT);
      await expect.soft(items.itemNamed(tooLong)).toHaveCount(0);
    });

    await test.step('3. add a 60-character name: listed, error hidden, input cleared', async () => {
      expect.soft(await addItem(page, atLimit)).toBe(201);
      await expect.soft(items.itemNamed(atLimit)).toHaveCount(1);
      await expect.soft(items.error).toBeHidden();
      await expect.soft(items.nameInput).toHaveValue('');
    });

    await test.step('4. reload: the 60-character name is still listed, the 61-character one is not', async () => {
      await reloadItems(page);
      await expect.soft(items.itemNamed(atLimit)).toHaveCount(1);
      await expect.soft(items.itemNamed(tooLong)).toHaveCount(0);
    });
  });
});
