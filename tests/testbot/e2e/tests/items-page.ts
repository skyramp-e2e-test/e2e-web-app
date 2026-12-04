// Page object and sign-in helper for the Items page, shared by the Items e2e tests.
import type { Page } from '@playwright/test';

export const username = () => {
  const u = process.env.SKYRAMP_UI_USERNAME;
  if (!u) throw new Error('SKYRAMP_UI_USERNAME is not set');
  return u;
};

export function itemsPage(page: Page) {
  return {
    userStatus: page.getByTestId('user-status'),
    newItem: page.getByLabel('New item'),
    addButton: page.getByRole('button', { name: 'Add item' }),
    error: page.getByTestId('item-error'),
    empty: page.getByTestId('items-empty'),
    list: page.getByTestId('items-list'),
  };
}

export async function signIn(page: Page, baseUrl: string) {
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!password) throw new Error('SKYRAMP_UI_PASSWORD is not set');
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(username());
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/items$/);
}

// The shared app keeps every item (there is no delete), so an empty list is made by answering the
// page's GET /api/items with []: either the first call only, or every call. POSTs go to the app.
export async function stubItemsList(page: Page, { times }: { times: number | 'all' }) {
  let left = times === 'all' ? Infinity : times;
  await page.route('**/api/items', async (route) => {
    if (route.request().method() === 'GET' && left > 0) {
      left -= 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
    return route.fallback();
  });
}

export const uniqueName = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
