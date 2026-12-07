// Calls to the app's items API, shared by the Items page tests.
import type { APIRequestContext } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

/** Creates an item through POST /api/items and returns it as the app stored it. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

/** Every item GET /api/items returns, in the app's (id) order. */
export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}
