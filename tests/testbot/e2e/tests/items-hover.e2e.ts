// Items page: each list entry carries the item's full name as its hover tooltip (title attribute).
// Started from a Skyramp walk recording; items made here carry "tbhover-" in their name.
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { test, expect, checkRequestPayload, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

type Item = { id: number; name: string };

function unique(): string {
  return `tbhover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  }
  return { email, password };
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

function itemsList(page: Page): Locator {
  return page.getByTestId('items-list');
}

function itemEntries(page: Page): Locator {
  return itemsList(page).getByRole('listitem');
}

// The list entry whose visible text is exactly `name`.
function entryByText(page: Page, name: string): Locator {
  return itemsList(page).getByText(name, { exact: true });
}

// Texts of the list entries in their on-page order, for checks of which entry comes last.
async function entryTexts(page: Page): Promise<string[]> {
  return itemEntries(page).allTextContents();
}

async function openItems(page: Page): Promise<void> {
  const loaded = page.waitForResponse((r) => r.request().method() === 'GET' && /\/api\/items([?#].*)?$/.test(r.url()));
  await page.goto(`${baseUrl}/items`);
  await loaded;
}

async function signIn(page: Page): Promise<string> {
  const { email, password } = credentials();
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/items$/);
  return email.trim().toLowerCase();
}

// Adds an item through the form and checks the POST body it sends.
async function addThroughForm(page: Page, typed: string): Promise<void> {
  await page.getByLabel('New item').fill(typed);
  const posted = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/items([?#].*)?$/.test(r.url()));
  await page.getByRole('button', { name: 'Add item' }).click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  expect(response.status()).toBe(201);
}

test.describe('Items page hover tooltip', () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test('an item stored before the page loads shows its full name as the hover title', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Hover seeded ${unique()}`;
    await createItem(request, name);
    const stored = (await listItems(request)).find((i) => i.name === name);
    expect(stored?.name).toBe(name);

    await openItems(page);
    const entry = entryByText(page, name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveAttribute('data-testid', 'item');
    await expect(entry).toHaveAttribute('title', name);
    await entry.hover();
    await expect(page.getByTitle(name, { exact: true })).toHaveText(name);
  });

  test('every entry gets its own name as its title, not that of another item', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = unique();
    const a = await createItem(request, `Hover first ${tag}`);
    const b = await createItem(request, `Hover second ${tag}`);

    await openItems(page);
    await expect(entryByText(page, a.name)).toHaveAttribute('title', a.name);
    await expect(entryByText(page, b.name)).toHaveAttribute('title', b.name);

    const entries = itemEntries(page);
    await expect(entries.filter({ hasText: tag })).toHaveCount(2);
    // A before B, as GET /api/items orders them (by id).
    await expect(entries.filter({ hasText: tag })).toHaveText([a.name, b.name]);
    await expect(entries.filter({ hasText: tag }).evaluateAll((els) => els.map((e) => e.getAttribute('title'))))
      .resolves.toEqual([a.name, b.name]);

    const mismatched = await entries.evaluateAll((els) =>
      els.filter((e) => e.getAttribute('title') !== e.textContent).map((e) => e.textContent));
    expect(mismatched).toEqual([]);
  });

  test('a 300-character name appears in the title in full', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const prefix = `Long hover ${unique()}`;
    const name = prefix + 'x'.repeat(300 - prefix.length);
    expect(name).toHaveLength(300);
    await createItem(request, name);

    await openItems(page);
    const entry = entryByText(page, name);
    await expect(entry).toHaveAttribute('title', name);
    const title = await entry.getAttribute('title');
    expect(title).toHaveLength(300);
    expect(title?.slice(-20)).toBe(name.slice(-20));
  });

  test('a name with HTML-like and special characters shows as literal text in the title', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Tip <b>bold</b> & "q" 'a' — ünï ${unique()}`;
    await createItem(request, name);

    await openItems(page);
    const entry = entryByText(page, name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveAttribute('title', name);
    await expect(entry).toHaveText(name);
    await expect.poll(() => entry.evaluate((e) => e.childElementCount)).toBe(0);
  });

  test('an item added through the form gets its title without a reload and keeps it after one', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Added hover ${unique()}`;
    await signIn(page);

    await addThroughForm(page, name);
    await expect.poll(async () => (await entryTexts(page)).at(-1)).toBe(name);
    await expect(entryByText(page, name)).toHaveAttribute('title', name);
    await expect(page.getByLabel('New item')).toHaveValue('');
    await expect(page.getByTestId('item-error')).toBeHidden();

    await page.reload();
    await expect(entryByText(page, name)).toHaveAttribute('title', name);
  });

  test('a name typed with surrounding spaces gets the trimmed name as its title', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const trimmed = `Spaced hover ${unique()}`;
    await signIn(page);

    await addThroughForm(page, `  ${trimmed}  `);
    const entry = entryByText(page, trimmed);
    await expect(entry).toHaveText(trimmed);
    await expect(entry).toHaveAttribute('title', trimmed);
    await expect(entry.evaluate((e) => e.getAttribute('title') === e.textContent)).resolves.toBe(true);
  });

  test('the list still shows one item entry per item, by name, in the order the API returns', async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = unique();
    await createItem(request, `List order one ${tag}`);
    await createItem(request, `List order two ${tag}`);

    await openItems(page);
    const items = await listItems(request);
    const entries = itemEntries(page);
    await expect(entries).toHaveCount(items.length);
    await expect(entries).toHaveText(items.map((i) => i.name));
    await expect(itemsList(page).getByTestId('item')).toHaveCount(items.length);
  });

  test('journey: sign in, add an item and hover it to read its full name', async ({ page, request }) => {
    test.setTimeout(90000);
    page = newSkyrampPlaywrightPage(page);
    const tag = unique();
    const seeded = await createItem(request, `Hover seeded ${tag}`);
    const prefix = `Journey long ${tag} `;
    const longName = prefix + 'y'.repeat(300 - prefix.length);
    let email = '';
    let countBefore = 0;

    await test.step('1. sign in on /login', async () => {
      email = await signIn(page);
      await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
    });

    await test.step('2. /items lists the server items, each with its own name as title', async () => {
      await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
      await expect.soft(entryByText(page, seeded.name)).toHaveAttribute('title', seeded.name);
      const items = await listItems(request);
      await expect.soft(itemEntries(page)).toHaveText(items.map((i) => i.name));
      const mismatched = await itemEntries(page).evaluateAll((els) =>
        els.filter((e) => e.getAttribute('title') !== e.textContent).map((e) => e.textContent));
      expect.soft(mismatched).toEqual([]);
      countBefore = await itemEntries(page).count();
    });

    await test.step('3. add a 300-character item through the form', async () => {
      await addThroughForm(page, longName);
      await expect.configure({ soft: true }).poll(async () => (await entryTexts(page)).at(-1)).toBe(longName);
      await expect.soft(entryByText(page, longName)).toHaveAttribute('title', longName);
      await expect.soft(page.getByLabel('New item')).toHaveValue('');
      await expect.soft(page.getByTestId('item-error')).toBeHidden();
    });

    await test.step('4. hover the new entry found by its title', async () => {
      const byTitle = page.getByTitle(longName, { exact: true });
      await byTitle.hover();
      await expect.soft(byTitle).toHaveAttribute('title', longName);
      await expect.soft(byTitle).toHaveText(longName);
    });

    await test.step('5. after a reload everything still holds', async () => {
      await page.reload();
      await expect.soft(page.getByTestId('user-status')).toHaveText(`Signed in as ${email}`);
      await expect.configure({ soft: true }).poll(async () => (await entryTexts(page)).at(-1)).toBe(longName);
      await expect.soft(entryByText(page, longName)).toHaveAttribute('title', longName);
      await expect.soft(itemEntries(page)).toHaveCount(countBefore + 1);
      await expect.soft(entryByText(page, seeded.name)).toHaveAttribute('title', seeded.name);
      const mismatched = await itemEntries(page).evaluateAll((els) =>
        els.filter((e) => e.getAttribute('title') !== e.textContent).map((e) => e.textContent));
      expect.soft(mismatched).toEqual([]);
      await expect.soft(page.getByLabel('New item')).toHaveValue('');
      await expect.soft(page.getByTestId('item-error')).toBeHidden();
    });
  });
});
