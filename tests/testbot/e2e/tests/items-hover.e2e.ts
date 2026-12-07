// Each item on the Items page shows its full name on hover (the list item's title attribute).
// Recorded with the Skyramp walk helper, then extended to check every part of each case's outcome.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { APIRequestContext, Locator, Page, Response } from '@playwright/test';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

type Item = { id: number; name: string };

// The tests here add items and check list order, so they run one after another in one worker.
test.describe.configure({ mode: 'serial' });

test.use({
  viewport: { width: 1280, height: 900 },
});

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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

function itemsListResponse(page: Page): Promise<Response> {
  return page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'GET',
  );
}

// Opens /items and returns the item list the page itself loaded, from GET /api/items.
async function openItems(page: Page): Promise<Item[]> {
  const listed = itemsListResponse(page);
  await page.goto(`${baseUrl}/items`);
  const res = await listed;
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

// Every list item's title and text, read together so the list cannot change in between.
async function titlesAndTexts(page: Page): Promise<{ title: string; text: string; children: number }[]> {
  return page.getByTestId('item').evaluateAll((lis) =>
    lis.map((li) => ({ title: li.getAttribute('title') ?? '', text: li.textContent ?? '', children: li.children.length })),
  );
}

// The list item whose whole text is exactly this name, found by its test id and text.
function itemNamed(page: Page, name: string): Locator {
  const exact = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  return page.getByTestId('item').filter({ hasText: exact });
}

// The text of the list's last item: the list order is what these checks are about.
async function lastItemText(page: Page): Promise<string> {
  const rows = await titlesAndTexts(page);
  return rows.length ? rows[rows.length - 1].text : '';
}

async function expectFullNameOnHover(li: Locator, name: string): Promise<void> {
  await li.hover();
  await expect(li).toHaveAttribute('title', name);
  await expect(li).toHaveJSProperty('textContent', name);
}

// Adds an item through the form and returns the request the form sent and the item it created.
async function addItemThroughForm(page: Page, typed: string): Promise<{ response: Response }> {
  await page.getByLabel('New item').fill(typed);
  const posted = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'POST',
  );
  const relisted = itemsListResponse(page);
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await posted;
  await relisted;
  return { response };
}

function setUp(page: Page): Page {
  page.setDefaultTimeout(pageTimeout);
  // Wrap playwright page with Skyramp page
  return newSkyrampPlaywrightPage(page);
}

test('stored items show their full name as the hover title', async ({ page, request }) => {
  test.setTimeout(60000);
  page = setUp(page);
  const suffix = uniqueSuffix();
  const alpha = await createItem(request, `Hover check alpha ${suffix}`);
  const beta = await createItem(request, `Hover check beta ${suffix}`);

  const listed = await openItems(page);

  await expect(page.getByTestId('item')).toHaveCount(listed.length);
  for (const item of [alpha, beta]) {
    const li = page.getByTestId('item').filter({ hasText: item.name });
    await expect(li).toHaveCount(1);
    await expectFullNameOnHover(li, item.name);
  }

  const rows = await titlesAndTexts(page);
  // The titles are the names from GET /api/items, in id order.
  expect(rows.map((r) => r.title)).toEqual(listed.map((i) => i.name));
  for (const row of rows) expect(row.title).toBe(row.text);
});

test('an item added through the form shows its full name on hover without a reload', async ({ page }) => {
  test.setTimeout(60000);
  page = setUp(page);
  const name = `Hover form item ${uniqueSuffix()}`;
  await openItems(page);
  let reloaded = false;
  page.on('load', () => {
    reloaded = true;
  });

  const { response } = await addItemThroughForm(page, `  ${name}  `);
  // Validate request payload
  checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
  expect(response.status()).toBe(201);
  expect(((await response.json()) as Item).name).toBe(name);

  await expect.poll(() => lastItemText(page)).toBe(name);
  const added = itemNamed(page, name);
  await expect(added).toHaveCount(1);
  await expectFullNameOnHover(added, name);
  await expect(page.getByLabel('New item')).toHaveValue('');
  await expect(page.getByTestId('item-error')).toBeHidden();
  expect(reloaded).toBe(false);
});

test('a 300-character item name is given in full in the hover title', async ({ page }) => {
  test.setTimeout(60000);
  page = setUp(page);
  const name = `Long hover ${uniqueSuffix()} `.padEnd(300, 'x');
  expect(name).toHaveLength(300);
  await openItems(page);

  const { response } = await addItemThroughForm(page, name);
  // Validate request payload
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);

  const li = page.getByTestId('item').filter({ hasText: name });
  await expect(li).toHaveCount(1);
  await expectFullNameOnHover(li, name);
  const title = await li.getAttribute('title');
  expect(title).toBe(name);
  expect(title).toHaveLength(300);
});

test('a name with markup and quotes is shown verbatim in the hover title', async ({ page, request }) => {
  test.setTimeout(60000);
  page = setUp(page);
  const name = `<b>Bold</b> & "quoted" 'x' ${uniqueSuffix()}`;
  await createItem(request, name);

  await openItems(page);

  const li = page.getByTestId('item').filter({ hasText: name });
  await expect(li).toHaveCount(1);
  await expectFullNameOnHover(li, name);
  await expect.poll(() => li.evaluate((el) => el.querySelectorAll('b').length)).toBe(0);
  await expect.poll(() => li.evaluate((el) => el.children.length)).toBe(0);
});

test('sign in, add an item and hover it to read its full name', async ({ page, request }) => {
  test.setTimeout(90000);
  page = setUp(page);
  const username = process.env.SKYRAMP_UI_USERNAME ?? '';
  const password = process.env.SKYRAMP_UI_PASSWORD ?? '';
  const name = `Journey hover item ${uniqueSuffix()} `.padEnd(270, 'y');

  await test.step('1. sign in on /login', async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel('Email').fill(username);
    await page.getByLabel('Password').fill(password);
    const listed = itemsListResponse(page);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await listed;
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId('user-status')).toContainText(`Signed in as ${username}`);
  });

  await test.step('2. hover each item already in the list', async () => {
    const rows = await titlesAndTexts(page);
    const res = await request.get(`${baseUrl}/api/items`, { headers: apiHeaders() });
    const stored = ((await res.json()) as Item[]).map((i) => i.name);
    for (const row of rows) expect.soft(row.title).toBe(row.text);
    // The page's list is the stored list as it was when the page loaded, in id order.
    expect.soft(rows.map((r) => r.title)).toEqual(stored.slice(0, rows.length));
    for (const text of new Set(rows.map((r) => r.text))) {
      const li = itemNamed(page, text);
      const matches = rows.filter((r) => r.text === text).length;
      await expect.soft(li).toHaveCount(matches);
      // A name stored more than once is checked on every copy; a single one is hovered as well.
      if (matches === 1) await li.hover();
      const titles = await li.evaluateAll((els) => els.map((el) => el.getAttribute('title')));
      expect.soft(titles).toEqual(Array(matches).fill(text));
    }
  });

  await test.step('3. add a long item through the New item form', async () => {
    const { response } = await addItemThroughForm(page, name);
    // Validate request payload
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    await expect.soft.poll(() => lastItemText(page)).toBe(name);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('4. hover the new item', async () => {
    const last = itemNamed(page, name);
    await expect.soft(last).toHaveCount(1);
    await last.hover();
    await expect.soft(last).toHaveAttribute('title', name);
    await expect.soft(last).toHaveJSProperty('textContent', name);
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
  });

  await test.step('5. reload /items and hover the new item again', async () => {
    const listed = await openItems(page);
    await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    const rows = await titlesAndTexts(page);
    expect.soft(rows.map((r) => r.title)).toEqual(listed.map((i) => i.name));
    expect.soft(rows.map((r) => r.text)).toEqual(listed.map((i) => i.name));
    expect.soft(listed[listed.length - 1].name).toBe(name);
    await expect.soft.poll(() => lastItemText(page)).toBe(name);
    const last = itemNamed(page, name);
    await expect.soft(last).toHaveCount(1);
    await last.hover();
    await expect.soft(last).toHaveAttribute('title', name);
    await expect.soft(last).toHaveJSProperty('textContent', name);
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
  });
});
