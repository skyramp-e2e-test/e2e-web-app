// Page object for /items and the item-seeding helpers the hover-title tests share.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

/**
 * A token unique to this run, put in every item name a test makes so it can find its own items (and the cleanup
 * script .skyramp/cleanup/delete-hover-items.sh can remove them: the app has no endpoint that deletes an item).
 * Always 10 characters: "tbh-" and 6 more.
 */
export function runId(): string {
  return "tbh-" + Math.random().toString(36).slice(2, 8).padEnd(6, "0");
}

export type Item = { id: number; name: string };

/** POST /api/items { name } and return the created item; fails unless the app answers 201. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status(), `POST /api/items for ${JSON.stringify(name)}`).toBe(201);
  return (await res.json()) as Item;
}

/** GET /api/items: every item, in the order the API returns them (by id). */
export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export class ItemsPage {
  readonly list: Locator;
  readonly items: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.nameInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The list entry whose whole text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Each entry's text and title, in list order. */
  async entries(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((lis) => lis.map((li) => ({ text: li.textContent ?? "", title: li.getAttribute("title") })));
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
