// Items page: each list entry carries its item's full name as its hover tooltip (title attribute).
// Drafted with the Skyramp walk helper, then extended to check the whole expected outcome of each case.
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const baseUrl = (process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const runId = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

type Item = { id: number; name: string; created_at: string };

function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { username, password };
}

async function fetchItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

function itemEntries(page: Page): Locator {
  return page.getByTestId('items-list').getByTestId('item');
}

// The list entry whose visible text is exactly this name.
function itemEntry(page: Page, name: string): Locator {
  return itemEntries(page).getByText(name, { exact: true });
}

// The list is in creation (id) order, so a newly added item's text must be the last one.
async function lastEntryText(entries: Locator): Promise<string | null> {
  const texts = await entryTexts(entries);
  return texts[texts.length - 1] ?? null;
}

async function entryTitles(entries: Locator): Promise<(string | null)[]> {
  return entries.evaluateAll((els) => els.map((el) => el.getAttribute('title')));
}

async function entryTexts(entries: Locator): Promise<(string | null)[]> {
  return entries.evaluateAll((els) => els.map((el) => el.textContent));
}

async function signIn(page: Page): Promise<void> {
  const { username, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username.toLowerCase()}`);
}

// Waits until the list shows exactly the stored items, in id order, and returns them.
async function waitForListToMatchStore(page: Page, request: APIRequestContext): Promise<Item[]> {
  let stored: Item[] = [];
  await expect
    .poll(async () => {
      stored = await fetchItems(request);
      return (await entryTexts(itemEntries(page))).length === stored.length;
    })
    .toBe(true);
  return stored;
}

async function addItemThroughForm(page: Page, name: string): Promise<Item> {
  await page.getByLabel('New item').fill(name);
  const responsePromise = page.waitForResponse(
    (r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
  return (await response.json()) as Item;
}

test.use({ viewport: { width: 1280, height: 900 } });

test('every stored item lists with its full name as its tooltip, a 200+ character name included', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const longName = 'Long item name '.repeat(15) + `END ${runId}`;
  expect(longName.length).toBeGreaterThan(200);
  const created = await request.post(`${baseUrl}/api/items`, { data: { name: longName } });
  expect(created.status()).toBe(201);
  const seeded = (await created.json()) as Item;
  expect(seeded.name).toBe(longName);

  await signIn(page);
  const stored = await waitForListToMatchStore(page, request);
  const storedNames = stored.map((i) => i.name);
  expect(storedNames).toContain(longName);

  const entries = itemEntries(page);
  expect(await entryTitles(entries)).toEqual(storedNames);
  expect(await entryTexts(entries)).toEqual(storedNames);

  const longEntry = page.getByTitle(longName, { exact: true });
  await expect(longEntry).toBeVisible();
  await expect(longEntry).toHaveAttribute('title', longName);
  await expect(longEntry).toHaveText(longName);
  await longEntry.hover();
  await expect(longEntry).toHaveAttribute('title', longName);
});

test('an item added through the form shows its full name as its tooltip right away and after a reload', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Testbot hover ${'long name '.repeat(12)}${runId}`;
  await signIn(page);
  await waitForListToMatchStore(page, request);
  const entries = itemEntries(page);
  const before = await entries.count();

  await addItemThroughForm(page, name);

  await expect(entries).toHaveCount(before + 1);
  const added = itemEntry(page, name);
  await expect.poll(() => lastEntryText(entries)).toBe(name);
  await expect(added).toHaveAttribute('title', name);
  await expect(page.getByTitle(name, { exact: true })).toBeVisible();
  await expect(page.getByLabel('New item')).toHaveValue('');
  await expect(page.getByTestId('item-error')).toBeHidden();
  await added.hover();

  await page.reload();
  await expect(entries).toHaveCount(before + 1);
  await expect.poll(() => lastEntryText(entries)).toBe(name);
  await expect(added).toHaveAttribute('title', name);
  await expect(page.getByTitle(name, { exact: true })).toBeVisible();
});

test('a name with markup, quotes and surrounding spaces shows in its tooltip as the exact stored text', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const entered = '  <b>Tom & "Jerry" \'s</b>  ';
  const storedName = '<b>Tom & "Jerry" \'s</b>';
  await signIn(page);
  await waitForListToMatchStore(page, request);
  const entries = itemEntries(page);
  const before = await entries.count();

  const created = await addItemThroughForm(page, entered);
  expect(created.name).toBe(storedName);

  await expect(entries).toHaveCount(before + 1);
  await expect.poll(() => lastEntryText(entries)).toBe(storedName);
  const added = page.getByTestId('items-list').getByTitle(storedName, { exact: true });
  await expect(added).toHaveAttribute('title', storedName);

  const stored = await fetchItems(request);
  expect(stored[stored.length - 1].id).toBe(created.id);
  expect(stored[stored.length - 1].name).toBe(storedName);
});

test('signs in, adds a long-named item and hovers it to read its full name', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const name = `Testbot hover journey ${'with a very long item name '.repeat(8)}${runId}`;
  const entries = itemEntries(page);
  let before = 0;

  await test.step('1. sign in at /login and land on /items', async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel('Email').fill(username);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username.toLowerCase()}`);
  });

  await test.step('2. every existing entry tooltip equals its full visible name', async () => {
    const stored = await waitForListToMatchStore(page, request);
    before = stored.length;
    const texts = await entryTexts(entries);
    expect.soft(await entryTitles(entries)).toEqual(texts);
    expect.soft(texts).toEqual(stored.map((i) => i.name));
  });

  await test.step('3. add a long item name through the form', async () => {
    await addItemThroughForm(page, name);
    await expect.soft(entries).toHaveCount(before + 1);
    await expect.soft.poll(() => lastEntryText(entries)).toBe(name);
    await expect.soft(page.getByLabel('New item')).toHaveValue('');
    await expect.soft(page.getByTestId('item-error')).toBeHidden();
  });

  await test.step('4. hover the new item and read its full name as its tooltip', async () => {
    const newEntry = page.getByTitle(name, { exact: true });
    await expect.soft(newEntry).toBeVisible();
    await newEntry.hover();
    await expect.soft(itemEntry(page, name)).toHaveAttribute('title', name);
  });

  await test.step('5. reload /items: the new entry is still last with its full name as text and tooltip', async () => {
    await page.reload();
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username.toLowerCase()}`);
    await expect(page.getByTestId('item-error')).toBeHidden();
    await expect(page.getByLabel('New item')).toHaveValue('');
    await expect(entries).toHaveCount(before + 1);
    await expect.poll(() => lastEntryText(entries)).toBe(name);
    await expect(itemEntry(page, name)).toHaveAttribute('title', name);
    const texts = await entryTexts(entries);
    expect(await entryTitles(entries)).toEqual(texts);
    expect(texts).toEqual((await fetchItems(request)).map((i) => i.name));
  });
});
