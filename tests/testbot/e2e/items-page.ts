// Items page locators and API helpers shared by the Items page browser tests.
import type { APIRequestContext, Page } from '@playwright/test';
import { checkRequestPayload, expect, getBaseUrl } from '@skyramp/skyramp';

export const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

export function itemsPage(page: Page) {
  return {
    navItems: page.getByTestId('nav-items'),
    heading: page.getByRole('heading', { level: 1 }),
    nameInput: page.getByLabel('New item'),
    addButton: page.getByRole('button', { name: 'Add item' }),
    error: page.getByTestId('item-error'),
    empty: page.getByTestId('items-empty'),
    list: page.getByTestId('items-list'),
    entries: page.getByTestId('items-list').getByTestId('item'),
  };
}

export function isItemsApi(url: string): boolean {
  return new URL(url).pathname === '/api/items';
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

/** Clicks the add button and returns the POST /api/items response, after checking the request body sent `name`. */
export async function submitItem(page: Page, name: string) {
  const ui = itemsPage(page);
  await ui.nameInput.fill(name);
  const responsePromise = page.waitForResponse(
    (r) => isItemsApi(r.url()) && r.request().method() === 'POST',
  );
  await ui.addButton.click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name });
  return response;
}
