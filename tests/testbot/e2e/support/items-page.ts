// Page object and API helpers for the Items page (/items) and its API (/api/items).
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

// The app (API) and the pages it serves; both default to the local app.
export const apiUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";
export const pagesUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || apiUrl;

// Every item these tests create carries this marker, so the cleanup script finds it
// (.skyramp/cleanup/delete-hover-items.sh); the app has no API to delete items.
export const ITEM_MARKER = "testbot-hover-";

export function uniqueSuffix(): string {
  return `${ITEM_MARKER}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface Item {
  id: number;
  name: string;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${apiUrl}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${apiUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return res.json();
}

export class ItemsPage {
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.items = page.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  // Opens /items and waits for the list's own GET /api/items to answer.
  async goto(): Promise<void> {
    const loaded = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await this.page.goto(`${pagesUrl}/items`);
    await loaded;
  }

  // The one list entry whose text holds `text` (a test's unique suffix).
  itemWithText(text: string): Locator {
    return this.items.filter({ hasText: text });
  }

  // Hovers an entry and returns the hover text (title) the browser would show.
  async hoverTitle(item: Locator): Promise<string | null> {
    await item.hover();
    return item.getAttribute("title");
  }

  // Each entry's text (exact, whitespace kept) and title, in list order.
  async entries(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((lis) =>
      lis.map((li) => ({ text: li.textContent ?? "", title: li.getAttribute("title") })),
    );
  }
}
