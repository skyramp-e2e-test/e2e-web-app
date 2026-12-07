// Items page: each item's full name is its hover tooltip (title), and the list
// still shows each name as text, one li per item, in the order GET /api/items returns.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { APIRequestContext, Page, Response } from '@playwright/test';

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
const apiUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || baseUrl;

// Tests here add items and check which one is last, so they run one at a time.
test.describe.configure({ mode: 'serial' });

type Item = { id: number; name: string };

const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function createItemViaApi(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${apiUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

const isItemsList = (r: Response) => r.request().method() === 'GET' && new URL(r.url()).pathname === '/api/items';

// Opens /items and returns the items the page itself loaded from GET /api/items.
async function openItemsPage(page: Page): Promise<Item[]> {
  const listed = page.waitForResponse(isItemsList);
  await page.goto(`${baseUrl}/items`);
  return (await (await listed).json()) as Item[];
}

function itemTitles(page: Page) {
  return page.getByTestId('items-list').getByTestId('item').evaluateAll((els) => els.map((el) => el.getAttribute('title')));
}

// The visible text of every item, in list order: used where the order is what is checked.
function itemTexts(page: Page) {
  return page.getByTestId('items-list').getByTestId('item').evaluateAll((els) => els.map((el) => el.textContent));
}

// The item in the list whose text is the given name.
function itemNamed(page: Page, name: string) {
  return page.getByTestId('items-list').getByTestId('item').filter({ hasText: name });
}

// How many bold elements the items list holds.
function boldCountInList(page: Page) {
  return page.getByTestId('items-list').evaluate((el) => el.getElementsByTagName('b').length);
}

// Adds an item through the form and returns the list the page reloaded after the save.
async function addItemThroughForm(page: Page, name: string): Promise<Item[]> {
  await page.getByLabel('New item').fill(name);
  const created = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/items');
  const relisted = page.waitForResponse(isItemsList);
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await created;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
  return (await (await relisted).json()) as Item[];
}

test('items already stored show their full name as tooltip on page load', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Hover seed ${unique()}`;
  await createItemViaApi(request, name);

  const apiItems = await openItemsPage(page);
  const names = apiItems.map((i) => i.name);
  const ids = apiItems.map((i) => i.id);
  expect(ids).toEqual([...ids].sort((x, y) => x - y));
  expect(names).toContain(name);

  const items = page.getByTestId('items-list').getByTestId('item');
  await expect(items).toHaveCount(names.length);
  await expect(items).toHaveText(names, { useInnerText: false });
  await expect.poll(() => itemTitles(page)).toEqual(names);

  const seeded = items.filter({ hasText: name });
  await expect(seeded).toHaveAttribute('title', name);
  await expect(seeded).toHaveText(name);
});

test('item added through the form shows its full name as tooltip without a reload', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Hover item ${unique()}`;
  await openItemsPage(page);
  await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

  await addItemThroughForm(page, `  ${name}  `);

  const added = itemNamed(page, name);
  await expect(added).toHaveCount(1);
  await expect.poll(async () => (await itemTexts(page)).at(-1)).toBe(name);
  await expect(added).toHaveText(name, { useInnerText: false });
  await added.hover();
  await expect(added).toHaveAttribute('title', name);
  await expect(page.getByLabel('New item')).toHaveValue('');
  await expect(page.getByTestId('item-error')).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
});

test('a 300-character name is given in full in the tooltip', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Long-${unique()}-`.padEnd(300, 'x');
  expect(name).toHaveLength(300);
  await openItemsPage(page);

  await addItemThroughForm(page, name);

  const added = itemNamed(page, name);
  await expect.poll(async () => (await itemTexts(page)).at(-1)).toBe(name);
  await expect(added).toHaveText(name, { useInnerText: false });
  await added.hover();
  await expect(added).toHaveAttribute('title', name);
  const title = await added.getAttribute('title');
  expect(title).toHaveLength(300);
  expect(title).toBe(name);
});

test('a name with markup and quotes appears literally in the tooltip', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `<b>Bold</b> & "quoted" 'x' ${unique()}`;
  await openItemsPage(page);

  await addItemThroughForm(page, name);

  const added = itemNamed(page, name);
  await expect.poll(async () => (await itemTexts(page)).at(-1)).toBe(name);
  await expect(added).toHaveAttribute('title', name);
  await expect(added).toHaveText(name, { useInnerText: false });
  expect(await added.evaluate((el) => el.textContent)).toBe(name);
  await expect.poll(() => boldCountInList(page)).toBe(0);
});

test('tooltip still holds the full name after reopening the page', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Reload item ${unique()}`;
  await openItemsPage(page);
  await addItemThroughForm(page, name);
  await expect(itemNamed(page, name)).toHaveAttribute('title', name);

  const listed = page.waitForResponse(isItemsList);
  await page.reload();
  await listed;

  const added = itemNamed(page, name);
  await expect(added).toHaveCount(1);
  await expect(added).toHaveText(name, { useInnerText: false });
  await expect(added).toHaveAttribute('title', name);
});

test('user adds items and sees each full name when hovering it', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const u = unique();
  const longName = `Long-${u}-`.padEnd(300, 'x');
  const markupName = `<b>Bold</b> & "quoted" 'x' ${u}`;
  const items = page.getByTestId('items-list').getByTestId('item');
  const longItem = itemNamed(page, longName);
  const markupItem = itemNamed(page, markupName);

  await test.step('1. open Items from the home page', async () => {
    await page.goto(`${baseUrl}/`);
    const listed = page.waitForResponse(isItemsList);
    await page.getByTestId('nav-items').click();
    const names = ((await (await listed).json()) as Item[]).map((i) => i.name);
    await expect.soft(page.getByRole('heading', { name: 'Items' })).toBeVisible();
    await expect.soft(items).toHaveCount(names.length);
    await expect.soft(items).toHaveText(names, { useInnerText: false });
    await expect.soft.poll(() => itemTitles(page)).toEqual(names);
  });

  await test.step('2. add a 300-character item through the form', async () => {
    await addItemThroughForm(page, longName);
    await expect.soft.poll(async () => (await itemTexts(page)).at(-1)).toBe(longName);
    await expect.soft(longItem).toHaveText(longName, { useInnerText: false });
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('3. hover the new item', async () => {
    await longItem.hover();
    await expect.soft(longItem).toHaveAttribute('title', longName);
    expect.soft(((await longItem.getAttribute('title')) ?? '').length).toBe(300);
    await expect.soft(page.getByRole('tooltip')).toHaveCount(0);
  });

  await test.step('4. add and hover an item whose name has markup and quotes', async () => {
    await addItemThroughForm(page, markupName);
    await markupItem.hover();
    await expect.soft.poll(async () => (await itemTexts(page)).at(-1)).toBe(markupName);
    await expect.soft(markupItem).toHaveText(markupName, { useInnerText: false });
    await expect.soft(markupItem).toHaveAttribute('title', markupName);
    await expect.soft.poll(() => boldCountInList(page)).toBe(0);
  });

  await test.step('5. reload and see both items with their full names', async () => {
    const listed = page.waitForResponse(isItemsList);
    await page.reload();
    const apiItems = (await (await listed).json()) as Item[];
    const names = apiItems.map((i) => i.name);
    await expect.soft(items).toHaveCount(names.length);
    await expect.soft(items).toHaveText(names, { useInnerText: false });
    await expect.soft.poll(() => itemTitles(page)).toEqual(names);
    expect.soft(names.slice(-2)).toEqual([longName, markupName]);
    await expect.soft.poll(async () => (await itemTexts(page)).slice(-2)).toEqual([longName, markupName]);
    await expect.soft.poll(async () => (await itemTitles(page)).slice(-2)).toEqual([longName, markupName]);
    await expect.soft(longItem).toHaveAttribute('title', longName);
    await expect.soft(markupItem).toHaveAttribute('title', markupName);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });
});
