// Page object for the Items page (/items) and the item data its tests create.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

// Every item these tests create carries this marker, so .skyramp/cleanup can find and remove them
// (the app has no API to delete an item).
export const ITEM_MARKER = "tbhover";

export function uniqueSuffix(): string {
  return `${ITEM_MARKER}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface StoredItem {
  id: number;
  name: string;
}

export async function createItemViaApi(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as StoredItem;
}

export async function listItemsViaApi(request: APIRequestContext): Promise<StoredItem[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as StoredItem[];
}

export class ItemsPage {
  readonly userStatus: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.nameInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = page.getByTestId("item");
  }

  async open(): Promise<void> {
    const loaded = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await this.page.goto(`${baseUrl}/items`);
    await loaded;
  }

  /** The list entry whose visible text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Types `typed` into New item and submits; returns the POST request body the page sent and the stored item. */
  async addItem(typed: string): Promise<{ body: Record<string, unknown>; created: StoredItem }> {
    await this.nameInput.fill(typed);
    const posted = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    const reloaded = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await this.addButton.click();
    const response = await posted;
    await reloaded;
    return { body: response.request().postDataJSON(), created: (await response.json()) as StoredItem };
  }

  /**
   * Texts of the list's entries up to and including the item with id `lastId`. Items other tests add later get
   * larger ids, so this part of the list is fixed and must equal GET /api/items up to that id, in order.
   */
  async textsUpTo(request: APIRequestContext, lastId: number): Promise<{ shown: string[]; stored: string[] }> {
    const stored = (await listItemsViaApi(request)).filter((i) => i.id <= lastId).map((i) => i.name);
    const shown = (await this.entries()).map((e) => e.text).slice(0, stored.length);
    return { shown, stored };
  }

  /** Each entry's visible text and title, in list order. */
  async entries(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((els) =>
      els.map((el) => ({ text: el.textContent ?? "", title: el.getAttribute("title") })),
    );
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
