// Page object for the Items page (/items) and the API it reads, shared by the Testbot item tests.
import { type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export interface StoredItem {
  id: number;
  name: string;
  created_at: string;
}

/** A suffix unique to this test run, so each test finds the records it made by the names it sent. */
export function runTag(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Creates an item through POST /api/items, as data saved before the page opens. */
export async function createItem(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name } });
  if (res.status() !== 201) {
    throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  }
  return (await res.json()) as StoredItem;
}

export class ItemsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page);
    this.heading = this.page.getByRole("heading", { name: "Items" });
    this.userStatus = this.page.getByTestId("user-status");
    this.newItemInput = this.page.getByLabel("New item");
    this.addItemButton = this.page.getByRole("button", { name: "Add item" });
    this.itemError = this.page.getByTestId("item-error");
    this.list = this.page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  /** The list entry whose whole text is exactly `name`. */
  item(name: string): Locator {
    const exact = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
    return this.items.filter({ hasText: exact });
  }

  /** Opens /items and returns the item list the page itself loaded from GET /api/items. */
  async open(): Promise<StoredItem[]> {
    const loaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.page.goto(`${appUrl}/items`);
    return (await (await loaded).json()) as StoredItem[];
  }

  /** Reloads /items and returns the item list the page loaded again. */
  async reload(): Promise<StoredItem[]> {
    const loaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.page.reload();
    return (await (await loaded).json()) as StoredItem[];
  }

  /** Types `name` into New item and clicks Add item; returns the POST /api/items request body. */
  async addItem(name: string): Promise<unknown> {
    await this.newItemInput.fill(name);
    const posted = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
    await this.addItemButton.click();
    return (await posted).request().postDataJSON();
  }

  /** Every list entry's text and title, in page order. */
  async entries(): Promise<{ text: string | null; title: string | null }[]> {
    return this.items.evaluateAll((lis) => lis.map((li) => ({ text: li.textContent, title: li.getAttribute("title") })));
  }
}
