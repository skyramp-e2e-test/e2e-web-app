// Calls to the app's items API shared by the Items page tests.
// The app has no endpoint to delete an item, so items these tests add stay in the app;
// each name starts with a run-unique prefix so they can be told apart.
import { getBaseUrl } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

export interface StoredItem {
  id: number;
  name: string;
  created_at: string;
}

/** A name unique to this run and this call. */
export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** POST /api/items and return the item the server stored. */
export async function createItem(name: string): Promise<StoredItem> {
  const res = await fetch(`${baseUrl}/api/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (res.status !== 201) {
    throw new Error(`POST /api/items answered ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as StoredItem;
}

/** GET /api/items: every stored item, in id order. */
export async function listItems(): Promise<StoredItem[]> {
  const res = await fetch(`${baseUrl}/api/items`);
  if (res.status !== 200) {
    throw new Error(`GET /api/items answered ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as StoredItem[];
}
