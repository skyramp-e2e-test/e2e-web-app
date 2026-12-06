// Items API calls and Items-page list reads shared by the hover-title tests.
import { expect, getBaseUrl } from "@skyramp/skyramp";
import type { APIRequestContext, Page } from "@playwright/test";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

export interface Item {
  id: number;
  name: string;
}

export interface ListEntry {
  text: string | null;
  title: string | null;
}

/** POST /api/items; asserts the 201 and returns the stored item. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

/** GET /api/items: every stored item, ordered by id. */
export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

/** Text and title attribute of every data-testid=item entry, in page order. */
export async function readEntries(page: Page): Promise<ListEntry[]> {
  return page
    .getByTestId("item")
    .evaluateAll((els) => els.map((el) => ({ text: el.textContent, title: el.getAttribute("title") })));
}

/**
 * The list shows, in order, every item GET /api/items returned before the page loaded, each with text and title both
 * exactly its name; the list holds no more entries than GET /api/items returns afterwards. Items are only ever added
 * (no delete route), so items other tests add meanwhile can only follow these.
 */
export async function expectListMatchesApi(
  page: Page,
  request: APIRequestContext,
  apiBefore: Item[],
): Promise<void> {
  const expected = apiBefore.map((item) => ({ text: item.name, title: item.name }));
  await expect.poll(async () => (await readEntries(page)).slice(0, expected.length)).toEqual(expected);
  const entries = await readEntries(page);
  const apiAfter = await listItems(request);
  expect(entries.length).toBeLessThanOrEqual(apiAfter.length);
  expect(entries.map((e) => e.title)).toEqual(apiAfter.slice(0, entries.length).map((i) => i.name));
  expect(entries.map((e) => e.text)).toEqual(apiAfter.slice(0, entries.length).map((i) => i.name));
}

/** Every entry's title equals its own text. */
export async function expectEveryTitleEqualsText(page: Page): Promise<void> {
  const entries = await readEntries(page);
  expect(entries.length).toBeGreaterThan(0);
  expect(entries.filter((e) => e.title !== e.text)).toEqual([]);
}
