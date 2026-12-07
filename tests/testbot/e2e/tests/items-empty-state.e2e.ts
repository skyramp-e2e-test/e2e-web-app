// Items page against the real app: the empty state, the list of item names and adding an item.
// Drafted from a Skyramp walk of the add-item flow, then extended per case.
//
// The journey "adds the first item to an empty items list" needs an empty items table (a fresh database), so it is
// declared first: Playwright runs the tests of this file in order, in one worker. The app has no endpoint to
// delete items, so the items these tests add stay in the database.
import { test, expect, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { baseUrl, createItem, itemsPage, listItems, submitItem } from '../items-page';

const pageTimeout = 15000;
const runId = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test('journey: adds the first item to an empty items list', async ({ page, request }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);

  await test.step('precondition: the app has no items (fresh database)', async () => {
    expect(await listItems(request), 'this journey needs an empty items table').toEqual([]);
  });

  await test.step('1. opens the Items page from the navigation', async () => {
    await page.goto(`${baseUrl}/`);
    await ui.navItems.click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step('2. sees the empty Items page', async () => {
    await expect.soft(ui.heading).toHaveText('Items');
    await expect.soft(ui.nameInput).toBeVisible();
    await expect.soft(ui.nameInput).toBeEditable();
    await expect.soft(ui.addButton).toBeVisible();
    await expect.soft(ui.empty).toBeVisible();
    await expect.soft(ui.empty).toHaveText('No items yet');
    await expect.soft(ui.entries).toHaveCount(0);
  });

  await test.step('3. a name of only spaces is refused and the empty message stays', async () => {
    const response = await submitItem(page, '   ');
    expect.soft(response.status()).toBe(400);
    await expect.soft(ui.error).toBeVisible();
    await expect.soft(ui.error).toContainText('name is required');
    await expect.soft(ui.entries).toHaveCount(0);
    await expect.soft(ui.empty).toBeVisible();
    await expect.soft(ui.empty).toHaveText('No items yet');
  });

  await test.step('4. adds "First item" and the empty message goes away', async () => {
    const response = await submitItem(page, 'First item');
    expect.soft(response.status()).toBe(201);
    await expect.soft(ui.entries).toHaveCount(1);
    await expect.soft(ui.entries).toHaveText(['First item']);
    await expect.soft(ui.empty).toBeHidden();
    await expect.soft(ui.error).toBeHidden();
    await expect.soft(ui.nameInput).toHaveValue('');
  });

  await test.step('5. after a reload the item is still listed and the message hidden', async () => {
    await page.reload();
    await expect(ui.heading).toHaveText('Items');
    await expect(ui.nameInput).toBeVisible();
    await expect(ui.nameInput).toHaveValue('');
    await expect(ui.addButton).toBeVisible();
    await expect(ui.entries).toHaveCount(1);
    await expect(ui.entries).toHaveText(['First item']);
    await expect(ui.empty).toBeHidden();
    await expect(ui.error).toBeHidden();
  });
});

test('lists every stored item by name, one entry per item', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  const names = [`Listed A ${runId}`, `Listed B ${runId}`];
  for (const name of names) await createItem(request, name);
  const stored = await listItems(request);

  await page.goto(`${baseUrl}/`);
  await ui.navItems.click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(ui.entries).toHaveCount(stored.length);
  await expect(ui.entries).toHaveText(stored.map((item) => item.name));
  for (const name of names) await expect(ui.entries.filter({ hasText: name })).toHaveText([name]);
  await expect(ui.empty).toBeHidden();
});

test('adding an item through the form appends its name to the list', async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  await createItem(request, `Existing ${runId}`);
  await page.goto(`${baseUrl}/items`);
  const before = (await listItems(request)).map((item) => item.name);
  await expect(ui.entries).toHaveCount(before.length);

  const name = `Added ${runId}`;
  const response = await submitItem(page, name);
  expect(response.status()).toBe(201);
  await expect(ui.entries).toHaveCount(before.length + 1);
  await expect(ui.entries).toHaveText([...before, name]);
  await expect(ui.nameInput).toHaveValue('');
});

test('shows the item name field and the submit button', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  await page.goto(`${baseUrl}/items`);
  await expect(ui.nameInput).toBeVisible();
  await expect(ui.nameInput).toBeEditable();
  await expect(ui.addButton).toBeVisible();
});

test('shows the page main heading', async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  await page.goto(`${baseUrl}/items`);
  await expect(ui.heading).toHaveText('Items');
});

test('journey: views a populated items list and adds another item', async ({ page, request }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const ui = itemsPage(page);
  const alpha = `Alpha ${runId}`;
  const beta = `Beta ${runId}`;
  const gamma = `Gamma ${runId}`;
  let before: string[] = [];

  await test.step('setup: two items stored through the API', async () => {
    await createItem(request, alpha);
    await createItem(request, beta);
    before = (await listItems(request)).map((item) => item.name);
  });

  await test.step('1. opens the Items page from the navigation', async () => {
    await page.goto(`${baseUrl}/`);
    await ui.navItems.click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
  });

  await test.step('2. sees one entry per stored item', async () => {
    await expect.soft(ui.entries).toHaveCount(before.length);
    await expect.soft(ui.entries.filter({ hasText: alpha })).toHaveText([alpha]);
    await expect.soft(ui.entries.filter({ hasText: beta })).toHaveText([beta]);
    await expect.soft(ui.empty).toBeHidden();
  });

  await test.step('3. adds another item', async () => {
    const response = await submitItem(page, gamma);
    expect.soft(response.status()).toBe(201);
    await expect.soft(ui.entries).toHaveCount(before.length + 1);
    await expect.soft(ui.entries).toHaveText([...before, gamma]);
    await expect.soft(ui.empty).toBeHidden();
  });

  await test.step('4. after a reload every item is still listed', async () => {
    await page.reload();
    const stored = await listItems(request);
    expect(stored.map((item) => item.name)).toEqual([...before, gamma]);
    await expect(ui.entries).toHaveCount(before.length + 1);
    await expect(ui.entries).toHaveText([...before, gamma]);
    await expect(ui.entries.filter({ hasText: alpha })).toHaveText([alpha]);
    await expect(ui.entries.filter({ hasText: beta })).toHaveText([beta]);
    await expect(ui.empty).toBeHidden();
    await expect(ui.error).toBeHidden();
  });
});
