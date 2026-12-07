// Each item row on /items shows the item's full name as its hover text (title attribute),
// and still shows the name as its text, in id order, with data-testid="item".
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { APIRequestContext, Locator, Page } from '@playwright/test';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
const pageTimeout = 15000;

type Item = { id: number; name: string };

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { email, password };
}

function unique(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The row whose whole text is exactly `name`. */
function itemRow(page: Page, name: string): Locator {
  return page.getByTestId('items-list').getByTestId('item')
    .filter({ hasText: new RegExp(`^\\s*${escapeRegExp(name.trim())}\\s*$`) });
}

async function apiItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

async function preparePage(page: Page): Promise<Page> {
  page.setDefaultTimeout(pageTimeout);
  return newSkyrampPlaywrightPage(page);
}

async function signIn(page: Page): Promise<void> {
  const { email, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
}

/** Adds an item through the form, checking the request body it sends and that the form resets. */
async function addItemThroughForm(page: Page, typed: string): Promise<void> {
  const input = page.getByLabel('New item');
  await input.fill(typed);
  const posted = page.waitForResponse(
    (r) => r.url().endsWith('/api/items') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  expect(response.status()).toBe(201);
  await expect(input).toHaveValue('');
  await expect(page.getByTestId('item-error')).toBeHidden();
}

/** Every rendered row's text and title, in order, equal GET /api/items names in id order. */
async function expectRowsMatchApi(page: Page, request: APIRequestContext): Promise<void> {
  const rows = page.getByTestId('items-list').getByTestId('item');
  await expect(rows).not.toHaveCount(0);
  const texts = await rows.allTextContents();
  const titles = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('title')));
  const testIds = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  const names = (await apiItems(request)).map((i) => i.name);
  // Other runs may add items after the page loaded; those come after, by id.
  expect(texts.length).toBeGreaterThan(0);
  expect(texts).toEqual(names.slice(0, texts.length));
  expect(titles).toEqual(names.slice(0, texts.length));
  expect(testIds).toEqual(texts.map(() => 'item'));
}

/** Last rows of the list (where the order is what the test checks). */
async function lastRows(page: Page, n: number): Promise<{ text: string; title: string | null }[]> {
  const rows = page.getByTestId('items-list').getByTestId('item');
  return rows.evaluateAll(
    (els, count) => els.slice(-count).map((e) => ({ text: e.textContent ?? '', title: e.getAttribute('title') })),
    n,
  );
}

test.describe('items page hover text', () => {
  test('every saved item, including one created before the page opened, has its full name as hover text', async ({ page, request }) => {
    page = await preparePage(page);
    const name = `Preexisting hover item ${unique()}`;
    const created = await request.post(`${baseUrl}/api/items`, { data: { name } });
    expect(created.status()).toBe(201);
    expect((await created.json()).name).toBe(name);

    await signIn(page);
    await expectRowsMatchApi(page, request);

    const row = itemRow(page, name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute('title', name);
    await expect(page.getByTitle(name, { exact: true })).toBeVisible();
  });

  test('an item added through the form has its full name as hover text without a reload', async ({ page }) => {
    page = await preparePage(page);
    const name = `Hover lamp ${unique()}`;
    await signIn(page);
    let navigated = false;
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) navigated = true; });

    await addItemThroughForm(page, name);
    const row = itemRow(page, name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute('title', name);
    expect(await lastRows(page, 1)).toEqual([{ text: name, title: name }]);
    expect(navigated).toBe(false);
  });

  test('a 500-character name is given in full as hover text', async ({ page }) => {
    page = await preparePage(page);
    const name = `Long ${unique()} `.padEnd(500, 'x');
    expect(name).toHaveLength(500);
    await signIn(page);

    await addItemThroughForm(page, name);
    const row = itemRow(page, name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute('title', name);
    const title = await row.getAttribute('title');
    expect(title).toHaveLength(500);
    expect(title).toBe(name);
  });

  test('a name with markup and quote characters is shown literally as hover text and row text', async ({ page }) => {
    page = await preparePage(page);
    const name = `<b>Tag & "quote" 'x'</b> ${unique()}`;
    await signIn(page);

    await addItemThroughForm(page, name);
    const row = itemRow(page, name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute('title', name);
    expect(await row.textContent()).toBe(name);
    expect(await row.evaluate((el) => el.childElementCount)).toBe(0);
    expect(await row.evaluate((el) => el.innerHTML)).not.toContain('<b>');
  });

  test('a name typed with surrounding spaces shows the trimmed saved name as hover text', async ({ page }) => {
    page = await preparePage(page);
    const name = `Spaced item ${unique()}`;
    await signIn(page);

    await addItemThroughForm(page, `   ${name}   `);
    const row = itemRow(page, name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute('title', name);
    expect(await row.textContent()).toBe(name);
    await expect(page.getByTitle(name, { exact: true })).toBeVisible();
  });

  test('journey: sign in, add an item and hover it to read its full name', async ({ page, request }) => {
    page = await preparePage(page);
    const name = `Hover lamp ${unique()}`;

    await test.step('1. sign in from /login', async () => {
      await signIn(page);
    });
    await test.step('2. every listed item has its name as text and hover title, in API order', async () => {
      await expect.soft(async () => expectRowsMatchApi(page, request)).toPass({ timeout: 5000 });
    });
    await test.step('3. add a new item through the form', async () => {
      await addItemThroughForm(page, name);
      expect.soft(await lastRows(page, 1)).toEqual([{ text: name, title: name }]);
    });
    await test.step('4. hover the new item', async () => {
      const row = itemRow(page, name);
      await row.hover();
      await expect.soft(row).toHaveAttribute('title', name);
      await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
    });
    await test.step('5. reload and hover the new item again', async () => {
      await page.reload();
      await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${credentials().email}`);
      const row = itemRow(page, name);
      await row.hover();
      await expect.soft(row).toHaveAttribute('title', name);
      await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
      const items = await apiItems(request);
      const mine = items.filter((i) => i.name === name);
      expect.soft(mine).toHaveLength(1);
      await expect.soft(page.getByLabel('New item')).toHaveValue('');
      await expect.soft(page.getByTestId('item-error')).toBeHidden();
      await expect.soft(async () => expectRowsMatchApi(page, request)).toPass({ timeout: 5000 });
      const rowNames = await page.getByTestId('items-list').getByTestId('item').allTextContents();
      expect.soft(rowNames.filter((t) => t === name)).toHaveLength(1);
    });
  });

  test('journey: add items with long, markup-like and space-padded names and hover each', async ({ page, request }) => {
    page = await preparePage(page);
    const u = unique();
    const longName = `Long ${u} `.padEnd(500, 'x');
    const markupName = `<b>Tag & "quote" 'x'</b> ${u}`;
    const spacedName = `Spaced item ${u}`;
    const expected = [longName, markupName, spacedName];

    await test.step('1. sign in from /login', async () => {
      await signIn(page);
    });
    await test.step('2. add a 500-character name and hover it', async () => {
      await addItemThroughForm(page, longName);
      const row = itemRow(page, longName);
      await row.hover();
      await expect.soft(row).toHaveAttribute('title', longName);
      expect.soft((await row.getAttribute('title'))?.length).toBe(500);
    });
    await test.step('3. add a markup-like name and hover it', async () => {
      await addItemThroughForm(page, markupName);
      const row = itemRow(page, markupName);
      await row.hover();
      await expect.soft(row).toHaveAttribute('title', markupName);
      expect.soft(await row.textContent()).toBe(markupName);
      expect.soft(await row.evaluate((el) => el.childElementCount)).toBe(0);
    });
    await test.step('4. add a space-padded name and hover it', async () => {
      await addItemThroughForm(page, `   ${spacedName}   `);
      const row = itemRow(page, spacedName);
      await row.hover();
      await expect.soft(row).toHaveAttribute('title', spacedName);
      expect.soft(await row.textContent()).toBe(spacedName);
      await expect.soft(page.getByTitle(spacedName, { exact: true })).toBeVisible();
    });
    await test.step('5. reload and hover the three new items again', async () => {
      await page.reload();
      await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${credentials().email}`);
      for (const n of expected) {
        const row = itemRow(page, n);
        await row.hover();
        await expect.soft(row).toHaveAttribute('title', n);
        await expect.soft(row).toHaveText(n);
      }
      const rows = page.getByTestId('items-list').getByTestId('item');
      const all = await rows.evaluateAll((els) => els.map((e) => ({ text: e.textContent, title: e.getAttribute('title') })));
      const mine = all.filter((r) => expected.includes(r.text ?? ''));
      expect.soft(mine).toEqual(expected.map((n) => ({ text: n, title: n })));
      expect.soft(await itemRow(page, markupName).evaluate((el) => el.childElementCount)).toBe(0);
      await expect.soft(page.getByLabel('New item')).toHaveValue('');
      await expect.soft(page.getByTestId('item-error')).toBeHidden();
      await expect.soft(async () => expectRowsMatchApi(page, request)).toPass({ timeout: 5000 });
    });
  });
});
