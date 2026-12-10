// The Items page shows how many items there are, above the list.

import { test, expect } from '@playwright/test';

// The pages' address; the package also runs outside Testbot, so there is no default to fall back on.
const UI_URL_VAR = 'SKYRAMP_TEST_SERVICE_URL_UI';
function uiUrl(): string {
  const url = process.env[UI_URL_VAR];
  if (!url) throw new Error(`${UI_URL_VAR} is not set: set it to the address the app's pages are served from`);
  return url;
}

test('items page shows the item count above the list', async ({ page }) => {
  const name = `count-r4-${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const created = await page.request.post(new URL('/api/items', uiUrl()).href, {
    data: { name },
  });
  expect(created.status()).toBe(201);

  await page.goto(new URL('/items', uiUrl()).href);
  const list = page.getByTestId('items-list');
  const items = list.getByTestId('item');
  await expect(items.filter({ hasText: name })).toBeVisible();
  const shown = await items.count();

  // The count is the number on the page outside the list that equals the number of items listed.
  const countText = page
    .getByText(new RegExp(`(^|\\D)${shown}(\\D|$)`))
    .and(page.locator(':not([data-testid="items-list"] *)'));
  await expect(countText).toBeVisible();

  const countBox = await countText.boundingBox();
  const listBox = await list.boundingBox();
  expect(countBox!.y).toBeLessThan(listBox!.y);
});
