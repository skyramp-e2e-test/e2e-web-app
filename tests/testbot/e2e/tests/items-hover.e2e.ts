// Items page: each item's full name is shown on hover (the list entry's title),
// and the list keeps rendering each item's name as text, in API (id) order.
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// Every name these tests create contains "tbhover-", so .skyramp/cleanup/delete-hover-items.sh can find it:
// the app has no endpoint to delete an item.
function uniqueTag(): string {
  return `tbhover-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function apiHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type Item = { id: number; name: string };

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

// The list entry whose whole text is exactly `name`.
function entryNamed(page: Page, name: string): Locator {
  return page.getByTestId('item').filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
}

async function openItems(page: Page): Promise<void> {
  await page.goto(`${baseUrl}/items`);
  await expect(page.getByTestId('user-status')).not.toBeEmpty();
}

async function expectFullNameOnHover(entry: Locator, name: string): Promise<void> {
  await expect(entry).toHaveCount(1);
  await entry.hover();
  await expect(entry).toHaveAttribute('title', name);
  await expect(entry).toHaveJSProperty('textContent', name);
}

test.describe('items page shows full item name on hover', () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test('an item that already exists shows its full name on hover', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Hover seed ${uniqueTag()}`;
    await createItem(request, name);

    await openItems(page);
    await expectFullNameOnHover(entryNamed(page, name), name);
    const stored = (await listItems(request)).filter((i) => i.name === name);
    expect(stored.map((i) => i.name)).toEqual([name]);
  });

  test('a 300-character name is shown in full on hover', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag();
    const suffix = ` END-${tag}`;
    const filler = 'Long hover name abcdefghij 0123456789 KLMNOPQRST '.repeat(10);
    const name = (filler.slice(0, 300 - suffix.length).trimEnd() + suffix).padStart(300, 'X');
    expect(name).toHaveLength(300);
    await createItem(request, name);

    await openItems(page);
    const entry = page.getByTestId('item').filter({ hasText: `END-${tag}` });
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute('title', name);
    expect(await entry.getAttribute('title')).toHaveLength(300);
    await expect(entry).toHaveJSProperty('textContent', name);
  });

  test('an item added through the form shows its full name on hover without a reload', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Added hover ${uniqueTag()}`;
    await openItems(page);
    await page.evaluate(() => {
      (window as unknown as { __noReload: boolean }).__noReload = true;
    });

    await page.getByLabel('New item').fill(name);
    const posted = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    const entry = entryNamed(page, name);
    await expectFullNameOnHover(entry, name);
    await expect(page.getByLabel('New item')).toHaveValue('');
    await expect(page.getByTestId('item-error')).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  });

  test('every entry tooltip is its own item name', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag();
    const names = [`Alpha ${tag}`, `Bravo ${tag}`, `Charlie ${tag}`];
    for (const n of names) await createItem(request, n);

    await openItems(page);
    for (const n of names) await expectFullNameOnHover(entryNamed(page, n), n);

    const entries = await page
      .getByTestId('item')
      .evaluateAll((els) => els.map((el) => ({ title: el.getAttribute('title'), text: el.textContent })));
    for (const e of entries) expect(e.title).toBe(e.text);

    const api = await listItems(request);
    const mineInApiOrder = api.filter((i) => i.name.includes(tag)).map((i) => i.name);
    expect(mineInApiOrder).toEqual(names);
    const mineOnPage = entries.filter((e) => (e.title ?? '').includes(tag)).map((e) => e.title);
    expect(mineOnPage).toEqual(mineInApiOrder);
    // Entries already on the page are the first items GET /api/items returns, in id order.
    expect(api.slice(0, entries.length).map((i) => i.name)).toEqual(entries.map((e) => e.title));
  });

  test('a name with markup and special characters is shown on hover literally', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag();
    const name = `<b>Bold</b> & "Quoted" 'Apos' — café ☕ ${tag}`;
    await createItem(request, name);

    await openItems(page);
    const entry = page.getByTestId('item').filter({ hasText: tag });
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute('title', name);
    await expect(entry).toHaveJSProperty('textContent', name);
    await expect(entry).toHaveJSProperty('childElementCount', 0);
    // No element (such as <b>) is created inside the list: it holds only the entries, each with no child elements.
    const childCounts = await page.getByTestId('item').evaluateAll((els) => els.map((el) => el.childElementCount));
    expect(childCounts).toEqual(childCounts.map(() => 0));
    await expect(page.getByTestId('items-list')).toHaveJSProperty('childElementCount', childCounts.length);
  });

  test('a name entered with surrounding spaces shows on hover as stored', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag();
    const typed = `   Padded ${tag}   `;
    const expected = `Padded ${tag}`;
    await openItems(page);

    await page.getByLabel('New item').fill(typed);
    const posted = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Add item' }).click();
    checkRequestPayload((await posted).request().postDataJSON(), { name: typed });

    const stored = (await listItems(request)).filter((i) => i.name.includes(tag)).map((i) => i.name);
    expect(stored).toEqual([expected]);
    const entry = page.getByTestId('item').filter({ hasText: tag });
    await expectFullNameOnHover(entry, expected);
  });

  test('the list shows each item name as text, in API order', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag();
    const names = [`First ${tag}`, `Second ${tag}`];
    for (const n of names) await createItem(request, n);

    await openItems(page);
    await expect(entryNamed(page, names[1])).toHaveCount(1);
    const texts = await page.getByTestId('item').allTextContents();
    const api = await listItems(request);

    expect(texts.filter((t) => t.includes(tag))).toEqual(names);
    expect(texts.length).toBeGreaterThanOrEqual(2);
    expect(texts.length).toBeLessThanOrEqual(api.length);
    // One entry per item, same names in id order (items created after the page loaded come last in the API).
    expect(texts).toEqual(api.slice(0, texts.length).map((i) => i.name));
  });
});

test('sign in, add an item with a long name and hover it to read the full name', async ({ page, request }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (username === undefined || password === undefined) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  const tag = uniqueTag();
  const name = `Journey long item name ${tag} ${'with plenty of words so it runs long '.repeat(6)}`.trimEnd().slice(0, 220).trimEnd();
  let before = 0;

  await test.step('1. sign in and land on /items', async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel('Email').fill(username);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
  });

  await test.step('2. add an item with a long name', async () => {
    await expect(page.getByTestId('items-list')).toBeAttached();
    // Wait for the first list load before counting.
    await page.waitForLoadState('networkidle');
    before = await page.getByTestId('item').count();
    await page.getByLabel('New item').fill(name);
    const posted = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Add item' }).click();
    checkRequestPayload((await posted).request().postDataJSON(), { name });
    await expect.soft(entryNamed(page, name)).toHaveCount(1);
    // The new item is the last entry in the list.
    await expect.soft.poll(async () => (await page.getByTestId('item').allTextContents()).at(-1)).toBe(name);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('3. hover the new item and read its full name', async () => {
    const entry = entryNamed(page, name);
    await entry.hover();
    await expect.soft(entry).toHaveAttribute('title', name);
  });

  await test.step('4. reload and hover the item again', async () => {
    await page.reload();
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    const entry = entryNamed(page, name);
    await expect.soft(entry).toHaveCount(1);
    await entry.hover();
    await expect.soft(entry).toHaveAttribute('title', name);
    await expect.soft(entry).toHaveJSProperty('textContent', name);
    const entries = await page
      .getByTestId('item')
      .evaluateAll((els) => els.map((el) => ({ title: el.getAttribute('title'), text: el.textContent })));
    expect.soft(entries.length).toBeGreaterThan(before);
    for (const e of entries) expect.soft(e.title).toBe(e.text);
    const api = await listItems(request);
    expect.soft(entries.map((e) => e.text)).toEqual(api.slice(0, entries.length).map((i) => i.name));
    expect.soft(api.filter((i) => i.name === name)).toHaveLength(1);
  });
});
