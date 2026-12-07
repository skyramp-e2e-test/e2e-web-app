// Items page: each item shows its full name as its hover tooltip (the li's title attribute).
// The native tooltip popup is not part of the DOM, so these tests check the title attribute it is drawn from.
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

type Item = { id: number; name: string; created_at: string };

// Every name a test here creates carries this marker, so the items it made can be found (and removed) by it.
function uniqueMarker(): string {
  return `tb-hover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function apiHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: apiHeaders() });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: apiHeaders() });
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { email, password };
}

async function signIn(page: Page): Promise<string> {
  const { email, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
  return email;
}

// Opens /items and returns the /api/items answer the page itself rendered from.
async function openItemsPage(page: Page): Promise<Item[]> {
  const itemsResponse = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'GET',
  );
  await page.goto(`${baseUrl}/items`);
  const items = (await (await itemsResponse).json()) as Item[];
  await expect(page.getByTestId('item')).toHaveCount(items.length);
  return items;
}

function itemNamed(page: Page, name: string): Locator {
  return page.getByTestId('items-list').getByText(name, { exact: true });
}

async function titlesAndTexts(page: Page): Promise<{ title: string | null; text: string | null }[]> {
  return page
    .getByTestId('item')
    .evaluateAll((lis) => lis.map((li) => ({ title: li.getAttribute('title'), text: li.textContent })));
}

// The order of the list is what this checks: the title and text of the item listed last.
async function lastTitleAndText(page: Page): Promise<{ title: string | null; text: string | null } | undefined> {
  return (await titlesAndTexts(page)).at(-1);
}

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test('every listed item has its full API name as its tooltip when the page loads', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const marker = uniqueMarker();
  const shortName = `${marker} short`;
  const longName = `${marker} long `.padEnd(300, 'z');
  expect(longName).toHaveLength(300);
  await createItem(request, shortName);
  await createItem(request, longName);

  const apiItems = await openItemsPage(page);
  const apiNames = apiItems.map((i) => i.name);
  expect(apiNames).toContain(shortName);
  expect(apiNames).toContain(longName);

  // In /api/items order, each li's title is that item's name, and the same string as its visible text.
  await expect
    .poll(() => titlesAndTexts(page))
    .toEqual(apiNames.map((name) => ({ title: name, text: name })));

  const shortLi = itemNamed(page, shortName);
  await expect(shortLi).toHaveAttribute('title', shortName);
  await expect(shortLi).toHaveText(shortName);

  const longLi = itemNamed(page, longName);
  await longLi.hover();
  await expect(longLi).toHaveAttribute('title', longName);
  expect(await longLi.getAttribute('title')).toHaveLength(300);
});

test('an item added through the form shows its trimmed full name as its tooltip right away and after reload', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  await signIn(page);
  const marker = uniqueMarker();
  const rawName = `  Hover check <b>&amp; "quotes" ${marker} ${'L'.repeat(150)}  `;
  const savedName = rawName.trim();

  const before = await openItemsPage(page);
  const items = page.getByTestId('item');

  await page.getByLabel('New item').fill(rawName);
  const postResponse = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await postResponse;
  checkRequestPayload(response.request().postDataJSON(), { name: rawName });
  expect(response.status()).toBe(201);
  expect(((await response.json()) as Item).name).toBe(savedName);

  // Without a reload: the new last item carries the saved name as text and title.
  await expect(page.getByLabel('New item')).toHaveValue('');
  await expect(page.getByTestId('item-error')).toBeHidden();
  await expect(items).toHaveCount(before.length + 1);
  await expect(itemNamed(page, savedName)).toHaveAttribute('title', savedName);
  await expect.poll(() => lastTitleAndText(page)).toEqual({ title: savedName, text: savedName });
  // Earlier items keep their own full names as titles.
  await expect
    .poll(async () => (await titlesAndTexts(page)).slice(0, before.length))
    .toEqual(before.map((i) => ({ title: i.name, text: i.name })));

  await page.reload();
  await expect(items).toHaveCount(before.length + 1);
  await expect(itemNamed(page, savedName)).toHaveAttribute('title', savedName);
  await expect.poll(() => lastTitleAndText(page)).toEqual({ title: savedName, text: savedName });
  await expect
    .poll(async () => (await titlesAndTexts(page)).slice(0, before.length))
    .toEqual(before.map((i) => ({ title: i.name, text: i.name })));
});

test('names with HTML, quotes, unicode or great length appear literally in the tooltip', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const marker = uniqueMarker();
  const specialName = `<img src=x onerror=alert(1)> & "q" 's' é 😀 ${marker}`;
  const veryLongName = `${marker}-`.padEnd(1000, 'x');
  expect(veryLongName).toHaveLength(1000);
  await createItem(request, specialName);
  await createItem(request, veryLongName);

  const dialogs: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });

  await openItemsPage(page);
  await page.waitForLoadState('networkidle');

  const specialLi = itemNamed(page, specialName);
  await specialLi.hover();
  await expect(specialLi).toHaveAttribute('title', specialName);
  expect(await specialLi.evaluate((li) => li.children.length)).toBe(0);
  await expect(page.getByTestId('items-list').locator('img')).toHaveCount(0);

  const longLi = itemNamed(page, veryLongName);
  await expect(longLi).toHaveAttribute('title', veryLongName);
  expect(await longLi.getAttribute('title')).toHaveLength(1000);
  expect(await longLi.evaluate((li) => li.children.length)).toBe(0);

  expect(dialogs).toEqual([]);
});

test('signed-in user adds an item with a long name and reads its full name on hover', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const marker = uniqueMarker();
  const savedName = `${marker} journey item with a deliberately long name `.padEnd(220, 'n');
  const items = page.getByTestId('item');
  let countBefore = 0;

  await test.step('1. sign in on /login and land on /items', async () => {
    const { email, password } = credentials();
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
  });

  await test.step('2. add an item whose long name has surrounding spaces', async () => {
    await expect(page.getByLabel('New item')).toBeVisible();
    countBefore = await items.count();
    await page.getByLabel('New item').fill(`  ${savedName}  `);
    const postResponse = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await postResponse;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${savedName}  ` });
    await expect.soft(items).toHaveCount(countBefore + 1);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(itemNamed(page, savedName)).toHaveText(savedName);
    await expect.poll(async () => (await lastTitleAndText(page))?.text).toBe(savedName);
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('3. hover the new item and read its full name', async () => {
    await itemNamed(page, savedName).hover();
    await expect.soft(itemNamed(page, savedName)).toHaveAttribute('title', savedName);
  });

  await test.step('4. reload; every item still shows its own full name on hover', async () => {
    await page.reload();
    await expect.soft(items).toHaveCount(countBefore + 1);
    const apiNames = (await listItems(request)).map((i) => i.name);
    await expect
      .soft(page.getByTestId('items-list').getByTestId('item'))
      .toHaveCount(apiNames.length);
    await itemNamed(page, savedName).hover();
    await expect.soft(itemNamed(page, savedName)).toHaveAttribute('title', savedName);
    await expect.poll(() => lastTitleAndText(page)).toEqual({ title: savedName, text: savedName });
    await expect
      .poll(() => titlesAndTexts(page))
      .toEqual(apiNames.map((name) => ({ title: name, text: name })));
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${credentials().email}`);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });
});
