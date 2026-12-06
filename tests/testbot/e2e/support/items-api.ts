import type { APIRequestContext } from "@playwright/test";

export type Item = { id: number; name: string; created_at: string };

/** A suffix unique to this run, so items this test makes can be found (and cleaned up) by name. */
export function runId(): string {
  return `tb-hover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function headers(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** POST /api/items; returns the item as the server stored it. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post("/api/items", { data: { name }, headers: headers() });
  if (res.status() !== 201) throw new Error(`POST /api/items gave ${res.status()}: ${await res.text()}`);
  return (await res.json()) as Item;
}

/** GET /api/items. */
export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get("/api/items", { headers: headers() });
  if (!res.ok()) throw new Error(`GET /api/items gave ${res.status()}`);
  return (await res.json()) as Item[];
}
