// Items page journeys (EWA-9 AC1, AC2), started from Skyramp walk recordings.
// The app has no route to delete an item: the items these tests make are named "testbot-items …" and are
// removed by .skyramp/cleanup/delete-test-items.sh.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

test.use({
  viewport: { width: 1280, height: 900 },
});

function credentials() {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through the login page');
  }
  return { username, password };
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`${baseUrl}/items`);
  await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
}

// The list is loaded by a fetch after the page shows: wait for it before reading.
async function gotoItems(page: Page) {
  const listed = page.waitForResponse((r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'GET');
  await page.goto(`${baseUrl}/items`);
  await listed;
}

test('an item added on the Items page is still listed after a reload', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  // Wrap playwright page with Skyramp page
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const name = `testbot-items Reload check ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const items = page.getByTestId('item');
  let before = 0;

  await test.step('1. sign in', async () => {
    const listed = page.waitForResponse((r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'GET');
    await signIn(page, username, password);
    await listed;
    before = await items.count();
  });

  await test.step('2. add an item through the form', async () => {
    const responsePromise = page.waitForResponse((r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'POST');
    await page.getByLabel('New item').fill(name);
    await page.getByRole('button', { name: 'Add item' }).click();
    const response = await responsePromise;
    // Validate request payload
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    await expect(page.getByText(name, { exact: true })).toHaveCount(1);
    await expect(page.getByTestId('items-list').getByText(name, { exact: true })).toHaveAttribute('data-testid', 'item');
    await expect(page.getByLabel('New item')).toHaveValue('');
    await expect(page.getByTestId('item-error')).toBeHidden();
    expect(await items.count()).toBeGreaterThanOrEqual(before + 1);
  });

  await test.step('3. reload the Items page', async () => {
    await gotoItems(page);
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    await expect(page.getByTestId('item-error')).toBeHidden();
    // Items are listed by id, and this one was added after every item counted before it.
    await expect(page.getByText(name, { exact: true })).toHaveCount(1);
    const texts = await items.allTextContents();
    const at = texts.indexOf(name);
    expect(at).toBeGreaterThanOrEqual(before);
    expect(texts.length).toBeGreaterThanOrEqual(before + 1);
  });
});

test('submitting an empty item name shows a message and adds no item', async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  // Wrap playwright page with Skyramp page
  page = newSkyrampPlaywrightPage(page);
  const { username, password } = credentials();
  const items = page.getByTestId('item');
  const input = page.getByLabel('New item');
  let listedBefore: string[] = [];

  await test.step('1. sign in', async () => {
    const listed = page.waitForResponse((r) => r.url() === `${baseUrl}/api/items` && r.request().method() === 'GET');
    await signIn(page, username, password);
    await listed;
    listedBefore = await items.allTextContents();
  });

  await test.step('2. submit the form with the name left empty', async () => {
    const posted: unknown[] = [];
    page.on('request', (r) => {
      if (r.url() === `${baseUrl}/api/items` && r.method() === 'POST') posted.push(r.postDataJSON());
    });
    await expect(input).toHaveValue('');
    await page.getByRole('button', { name: 'Add item' }).click();
    // Let any request the submit fires, and the list reload after it, finish.
    await page.waitForLoadState('networkidle');
    // Either the page shows the server's refusal, or the browser refuses the empty required field.
    await expect
      .configure({ soft: true })
      .poll(async () => {
        const error = page.getByTestId('item-error');
        if (await error.isVisible()) return (await error.textContent())?.trim();
        const validation = await input.evaluate((el: HTMLInputElement) => el.validationMessage);
        return validation ? 'browser validation' : 'no message';
      })
      .toMatch(/^(name is required|browser validation)$/);
    // Any request the form did send carried the empty name it was given.
    for (const body of posted) checkRequestPayload(body, { name: '' });
    const listedNow = await items.allTextContents();
    expect.soft(listedNow.slice(0, listedBefore.length)).toEqual(listedBefore);
    expect.soft(listedNow.slice(listedBefore.length).filter((text) => text.trim() === '')).toEqual([]);
  });

  await test.step('3. reload the Items page', async () => {
    await gotoItems(page);
    await expect(page.getByTestId('user-status')).toHaveText(`Signed in as ${username}`);
    const listedNow = await items.allTextContents();
    expect(listedNow.slice(0, listedBefore.length)).toEqual(listedBefore);
    expect(listedNow.slice(listedBefore.length).filter((text) => text.trim() === '')).toEqual([]);
  });
});
