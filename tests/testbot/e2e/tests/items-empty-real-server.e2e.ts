// Items page with the app's own empty list (EWA-8 AC1), no stubbed response.
// Runs only against an app whose items table is empty, such as a freshly started one.
import { test, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import { itemsPage, signIn } from './items-page';

const baseUrl = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

test('shows No items yet when the app has no items', async ({ page, request }) => {
  const res = await request.get(`${baseUrl}/api/items`);
  const items = await res.json();
  test.skip(Array.isArray(items) && items.length > 0, 'the app already has items; this needs a fresh app with none');
  page = newSkyrampPlaywrightPage(page);
  const loaded = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'GET');
  await signIn(page, baseUrl);
  expect(await (await loaded).json()).toEqual([]);
  const ui = itemsPage(page);
  await expect(ui.empty).toBeVisible();
  await expect(ui.empty).toHaveText('No items yet');
  await expect(ui.list.getByTestId('item')).toHaveCount(0);
});
