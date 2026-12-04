// Items page: the empty-list message (EWA-8 AC1, AC2) and adding an item (requirements.csv AC1).
// Drafted with the Skyramp walk helper, then extended by hand.
import type { Page, Response } from '@playwright/test';
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { itemsPage, signIn, stubItemsList, uniqueName, username } from './items-page';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

test.use({ viewport: { width: 1280, height: 900 } });

const isItemsGet = (r: Response) => r.url().endsWith('/api/items') && r.request().method() === 'GET';
const isItemsPost = (r: Response) => r.url().endsWith('/api/items') && r.request().method() === 'POST';

async function addItem(page: Page, name: string) {
  const ui = itemsPage(page);
  await ui.newItem.fill(name);
  const post = page.waitForResponse(isItemsPost);
  const reload = page.waitForResponse((r) => isItemsGet(r));
  await ui.addButton.click();
  const res = await post;
  checkRequestPayload(res.request().postDataJSON(), { name });
  return { post: res, nextGet: reload };
}

test.describe('Items page empty-list message', () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test('shows No items yet when the items list is empty', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await stubItemsList(page, { times: 'all' });
    const loaded = page.waitForResponse(isItemsGet);
    await signIn(page, baseUrl);
    await loaded;
    const ui = itemsPage(page);
    await expect(ui.empty).toBeVisible();
    await expect(ui.empty).toHaveText('No items yet');
    await expect(ui.list.getByTestId('item')).toHaveCount(0);
  });

  test('keeps No items yet when a blank item is refused', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await stubItemsList(page, { times: 'all' });
    const loaded = page.waitForResponse(isItemsGet);
    await signIn(page, baseUrl);
    await loaded;
    const ui = itemsPage(page);
    await expect(ui.empty).toHaveText('No items yet');
    await ui.newItem.fill('   ');
    const post = page.waitForResponse(isItemsPost);
    await ui.addButton.click();
    const res = await post;
    checkRequestPayload(res.request().postDataJSON(), { name: '   ' });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: 'name is required' });
    await expect(ui.error).toBeVisible();
    await expect(ui.error).toHaveText('name is required');
    await expect(ui.empty).toBeVisible();
    await expect(ui.empty).toHaveText('No items yet');
    await expect(ui.list.getByTestId('item')).toHaveCount(0);
  });

  test('hides No items yet when items are listed on load', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const errors: Error[] = [];
    page.on('pageerror', (e) => errors.push(e));
    const name = uniqueName('ewa8-present');
    const created = await request.post(`${baseUrl}/api/items`, { data: { name } });
    expect(created.status()).toBe(201);
    const loaded = page.waitForResponse(isItemsGet);
    await signIn(page, baseUrl);
    const apiItems: { name: string }[] = await (await loaded).json();
    expect(apiItems.map((i) => i.name)).toContain(name);
    const ui = itemsPage(page);
    // The page lists exactly what its own GET /api/items answered, in that order.
    await expect(ui.list.getByTestId('item')).toHaveText(apiItems.map((i) => i.name));
    await expect(ui.empty).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('hides No items yet without a reload when the first item is added, and after reload', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    await stubItemsList(page, { times: 1 });
    const loaded = page.waitForResponse(isItemsGet);
    await signIn(page, baseUrl);
    await loaded;
    const ui = itemsPage(page);
    await expect(ui.empty).toHaveText('No items yet');
    await expect(ui.empty).toBeVisible();
    await expect(ui.list.getByTestId('item')).toHaveCount(0);

    const name = uniqueName('ewa8-first');
    const urlBefore = page.url();
    let loads = 0;
    page.on('load', () => { loads += 1; });
    const { post, nextGet } = await addItem(page, name);
    expect(post.status()).toBe(201);
    const apiItems: { name: string }[] = await (await nextGet).json();
    await expect(ui.list.getByTestId('item')).toHaveText(apiItems.map((i) => i.name));
    await expect(ui.list.getByTestId('item').filter({ hasText: name })).toHaveText([name]);
    await expect(ui.empty).toBeHidden();
    await expect(ui.newItem).toHaveValue('');
    await expect(ui.error).toBeHidden();
    expect(page.url()).toBe(urlBefore);
    expect(loads).toBe(0);

    await test.step('reload keeps the item and the message hidden', async () => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      const again = page.waitForResponse(isItemsGet);
      await page.reload();
      const after: { name: string }[] = await (await again).json();
      expect(after.map((i) => i.name)).toContain(name);
      await expect(ui.list.getByTestId('item').filter({ hasText: name })).toHaveText([name]);
      await expect(ui.empty).toBeHidden();
    });
  });
});

test.describe('Items page Add item button', () => {
  test('lists the added name without a reload', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    page.setDefaultTimeout(15000);
    const errors: Error[] = [];
    page.on('pageerror', (e) => errors.push(e));
    const loaded = page.waitForResponse(isItemsGet);
    await signIn(page, baseUrl);
    await loaded;
    const ui = itemsPage(page);
    const name = uniqueName('csv1');
    const urlBefore = page.url();
    const { post, nextGet } = await addItem(page, name);
    expect(post.status()).toBe(201);
    expect((await post.json()).name).toBe(name);
    const apiItems: { name: string }[] = await (await nextGet).json();
    await expect(ui.list.getByTestId('item')).toHaveText(apiItems.map((i) => i.name));
    await expect(ui.list.getByTestId('item').filter({ hasText: name })).toHaveText([name]);
    await expect(ui.error).toBeHidden();
    expect(page.url()).toBe(urlBefore);
    expect(errors).toEqual([]);
  });

  test('lists a name typed with surrounding spaces by its trimmed name', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    page.setDefaultTimeout(15000);
    const loaded = page.waitForResponse(isItemsGet);
    await signIn(page, baseUrl);
    await loaded;
    const ui = itemsPage(page);
    const name = uniqueName('csv1-trim');
    const { post, nextGet } = await addItem(page, `  ${name}  `);
    expect(post.status()).toBe(201);
    await nextGet;
    await expect(ui.list.getByTestId('item').filter({ hasText: name })).toHaveText([name]);
  });
});

test.describe('Items page journeys', () => {
  test('sign in, see the empty Items page, add the first item', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    page.setDefaultTimeout(15000);
    const ui = itemsPage(page);
    const name = uniqueName('ewa8-j1');
    await test.step('1. open home and follow the Login link', async () => {
      await page.goto(`${baseUrl}/`);
      await page.getByTestId('nav-login').click();
      await expect(page).toHaveURL(/\/login$/);
    });
    await test.step('2. sign in with the first items load answered empty', async () => {
      await stubItemsList(page, { times: 1 });
      await page.getByLabel('Email').fill(username());
      await page.getByLabel('Password').fill(process.env.SKYRAMP_UI_PASSWORD ?? '');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page).toHaveURL(/\/items$/);
      await expect.soft(ui.userStatus).toHaveText(`Signed in as ${username()}`);
    });
    await test.step('3. the empty list shows No items yet', async () => {
      await expect.soft(ui.empty).toBeVisible();
      await expect.soft(ui.empty).toHaveText('No items yet');
      await expect.soft(ui.list.getByTestId('item')).toHaveCount(0);
    });
    await test.step('4. add the first item', async () => {
      const { post, nextGet } = await addItem(page, name);
      expect.soft(post.status()).toBe(201);
      await nextGet;
      await expect.soft(ui.list.getByTestId('item').filter({ hasText: name })).toHaveText([name]);
      await expect.soft(ui.empty).toBeHidden();
      await expect.soft(ui.newItem).toHaveValue('');
      await expect.soft(ui.error).toBeHidden();
    });
    await test.step('5. reload the Items page without the stub', async () => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      const again = page.waitForResponse(isItemsGet);
      await page.reload();
      const apiItems: { name: string }[] = await (await again).json();
      await expect.soft(ui.userStatus).toHaveText(`Signed in as ${username()}`);
      await expect.soft(ui.list.getByTestId('item')).toHaveText(apiItems.map((i) => i.name));
      await expect.soft(ui.list.getByTestId('item').filter({ hasText: name })).toHaveText([name]);
      await expect.soft(ui.empty).toBeHidden();
      await expect.soft(ui.error).toBeHidden();
      await expect.soft(ui.newItem).toHaveValue('');
    });
  });

  test('try to add a blank item on the empty Items page', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    page.setDefaultTimeout(15000);
    const ui = itemsPage(page);
    await test.step('1. sign in with every items load answered empty', async () => {
      await stubItemsList(page, { times: 'all' });
      await page.goto(`${baseUrl}/login`);
      await page.getByLabel('Email').fill(username());
      await page.getByLabel('Password').fill(process.env.SKYRAMP_UI_PASSWORD ?? '');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page).toHaveURL(/\/items$/);
      await expect.soft(ui.userStatus).toHaveText(`Signed in as ${username()}`);
    });
    await test.step('2. the empty list shows No items yet', async () => {
      await expect.soft(ui.empty).toHaveText('No items yet');
      await expect.soft(ui.empty).toBeVisible();
      await expect.soft(ui.list.getByTestId('item')).toHaveCount(0);
    });
    await test.step('3. submit three spaces', async () => {
      await ui.newItem.fill('   ');
      const post = page.waitForResponse(isItemsPost);
      await ui.addButton.click();
      expect.soft((await post).status()).toBe(400);
      await expect.soft(ui.error).toHaveText('name is required');
      await expect.soft(ui.error).toBeVisible();
      await expect.soft(ui.empty).toBeVisible();
      await expect.soft(ui.empty).toHaveText('No items yet');
      await expect.soft(ui.list.getByTestId('item')).toHaveCount(0);
      await expect.soft(ui.userStatus).toHaveText(`Signed in as ${username()}`);
    });
  });
});
