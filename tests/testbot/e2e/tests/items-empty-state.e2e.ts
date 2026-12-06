// Items page empty-state message (EWA-8 AC1, EWA-8 AC2) and adding an item (requirements.csv AC1).
// Drafted from a Skyramp walk of the add-item flow, then extended per case.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
const ITEMS_API = '**/api/items';

// Items these tests create start with this prefix; the app has no delete endpoint, so
// .skyramp/cleanup/items-empty-state.sh removes them afterwards.
const uniqueName = (label: string) =>
  `tb-empty-state-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function credentials() {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { username, password };
}

async function signIn(page: Page) {
  const { username, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
}

// The page's first GET /api/items answers [] (an empty items table); later requests reach the app.
async function stubFirstItemsLoadEmpty(page: Page) {
  await page.route(ITEMS_API, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    : route.fallback(), { times: 1 });
}

async function waitForItemsLoaded(page: Page, load: () => Promise<unknown>) {
  const loaded = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'GET');
  await load();
  await loaded;
}

async function addItem(page: Page, name: string) {
  await page.getByLabel('New item').fill(name);
  const post = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await post;
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response;
}

const items = (page: Page) => page.getByTestId('items-list').getByTestId('item');

test.use({ viewport: { width: 1280, height: 900 } });

test.describe('Items page empty state', () => {
  test('with no items the page shows the empty-state message and no items', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await page.route(ITEMS_API, (route) => route.request().method() === 'GET'
      ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      : route.fallback());
    await waitForItemsLoaded(page, () => signIn(page));

    await expect(page.getByTestId('items-empty')).toBeVisible();
    await expect(page.getByTestId('items-empty')).toHaveText('No items yet');
    await expect(items(page)).toHaveCount(0);
  });

  test('a refused add on the empty page keeps the empty-state message beside the error', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await page.route(ITEMS_API, (route) => route.request().method() === 'GET'
      ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      : route.fallback());
    await waitForItemsLoaded(page, () => signIn(page));
    await expect(page.getByTestId('items-empty')).toBeVisible();

    const response = await addItem(page, '   ');
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: 'name is required' });

    await expect(page.getByTestId('item-error')).toBeVisible();
    await expect(page.getByTestId('item-error')).toHaveText('name is required');
    await expect(page.getByTestId('items-empty')).toBeVisible();
    await expect(page.getByTestId('items-empty')).toHaveText('No items yet');
    await expect(items(page)).toHaveCount(0);
  });

  async function expectListedItemsHideMessage(page: Page, names: string[]) {
    const body = names.map((name, i) => ({ id: i + 1, name, created_at: '2026-01-01T00:00:00Z' }));
    await page.route(ITEMS_API, (route) => route.request().method() === 'GET'
      ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      : route.fallback());
    await waitForItemsLoaded(page, () => signIn(page));

    await expect(items(page)).toHaveText(names);
    await expect(page.getByTestId('items-empty')).toBeHidden();
  }

  test('with one item the empty-state message is hidden and each item is listed in order', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await expectListedItemsHideMessage(page, ['Mocked']);
  });

  test('with three items the empty-state message is hidden and each item is listed in order', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await expectListedItemsHideMessage(page, ['A', 'B', 'C']);
  });

  test('adding the first item hides the empty-state message without a reload', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await stubFirstItemsLoadEmpty(page);
    await waitForItemsLoaded(page, () => signIn(page));
    await expect(page.getByTestId('items-empty')).toBeVisible();
    await expect(page.getByTestId('items-empty')).toHaveText('No items yet');

    // A marker on window survives only while no reload or navigation happens.
    await page.evaluate(() => { (window as unknown as { noReload: boolean }).noReload = true; });
    const name = uniqueName('first');
    const response = await addItem(page, name);
    expect(response.status()).toBe(201);

    await expect(items(page).filter({ hasText: name })).toHaveText([name]);
    await expect(page.getByTestId('items-empty')).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);
  });

  test('after an item is added a reload keeps the item listed and the message hidden', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await stubFirstItemsLoadEmpty(page);
    await waitForItemsLoaded(page, () => signIn(page));
    const name = uniqueName('reload');
    expect((await addItem(page, name)).status()).toBe(201);
    await expect(items(page).filter({ hasText: name })).toHaveText([name]);

    await waitForItemsLoaded(page, () => page.reload());
    await expect(items(page).filter({ hasText: name })).toHaveText([name]);
    await expect(page.getByTestId('items-empty')).toBeHidden();
  });

  test('Add item appends the entered name after the items already listed and stores it', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await waitForItemsLoaded(page, () => signIn(page));
    const existing = uniqueName('existing');
    expect((await addItem(page, existing)).status()).toBe(201);
    await expect(items(page).filter({ hasText: existing })).toHaveText([existing]);
    const before = await items(page).allTextContents();

    const name = uniqueName('added');
    expect((await addItem(page, name)).status()).toBe(201);
    await expect(items(page)).toHaveText([...before, name]);

    const stored = await (await page.request.get(`${baseUrl}/api/items`)).json();
    expect(stored.filter((item: { name: string }) => item.name === name)).toHaveLength(1);

    const padded = uniqueName('padded');
    expect((await addItem(page, `  ${padded}  `)).status()).toBe(201);
    await expect(items(page)).toHaveText([...before, name, padded]);
  });
});

test('sign in, see there are no items yet, add the first item', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username } = credentials();
  const name = uniqueName('journey');

  await test.step('1. sign in at /login', async () => {
    await waitForItemsLoaded(page, () => signIn(page));
  });

  await test.step('2. look at the Items list as the app returns it', async () => {
    // Runs against the real app: the items table is empty only on a fresh app, so the
    // empty-state message itself is checked by the dedicated empty-list test above.
    const stored: { name: string }[] = await (await page.request.get(`${baseUrl}/api/items`)).json();
    await expect.soft(items(page)).toHaveText(stored.map((item) => item.name));
  });

  await test.step('3. add the first item through the form', async () => {
    const response = await addItem(page, name);
    expect.soft(response.status()).toBe(201);
    await expect.soft(items(page).filter({ hasText: name })).toHaveText([name]);
    await expect.soft(page.getByTestId('items-empty')).toBeHidden();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('4. reload the Items page', async () => {
    await waitForItemsLoaded(page, () => page.reload());
    const stored: { id: number; name: string }[] = await (await page.request.get(`${baseUrl}/api/items`)).json();
    const ids = stored.map((item) => item.id);
    expect.soft(ids).toEqual([...ids].sort((a, b) => a - b));
    expect.soft(stored.filter((item) => item.name === name)).toHaveLength(1);
    expect.soft(stored.at(-1)?.name).toBe(name);
    await expect.soft(items(page)).toHaveText(stored.map((item) => item.name));
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    await expect.soft(items(page).filter({ hasText: name })).toHaveText([name]);
    await expect.soft(page.getByTestId('items-empty')).toBeHidden();
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });
});
