import { expect, type APIRequestContext, type Locator, type Page, type Response } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

export interface StoredItem {
  id: number;
  name: string;
}

/** A suffix unique to this run, so the items a test makes can be found by the names it sent. */
export function runId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Creates an item through POST /api/items and returns what the app stored. */
export async function createItem(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as StoredItem;
}

/** Items page (/items): the Add item form and the items list. */
export class ItemsPage {
  readonly page: Page;
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly itemsList: Locator;
  readonly items: Locator;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page) as Page;
    this.userStatus = this.page.getByTestId("user-status");
    this.newItemInput = this.page.getByLabel("New item");
    this.addItemButton = this.page.getByRole("button", { name: "Add item" });
    this.itemError = this.page.getByTestId("item-error");
    this.itemsList = this.page.getByTestId("items-list");
    this.items = this.itemsList.getByTestId("item");
  }

  /** Opens /items and returns the items its own GET /api/items answered with. */
  async open(): Promise<StoredItem[]> {
    const loaded = this.waitForItemsLoad();
    await this.page.goto(`${baseUrl}/items`);
    return (await (await loaded).json()) as StoredItem[];
  }

  waitForItemsLoad(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
  }

  /** The list entry whose whole text is the given name. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** The visible text of every entry, in list order (the order is what callers check). */
  async itemTexts(): Promise<(string | null)[]> {
    return this.items.evaluateAll((els) => els.map((el) => el.textContent));
  }

  /** Fills New item, clicks Add item; returns the POST and the list reload that follows it. */
  async addItem(name: string): Promise<{ post: Response; reload: StoredItem[] }> {
    await this.newItemInput.fill(name);
    const post = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
    const reload = this.waitForItemsLoad();
    await this.addItemButton.click();
    const postRes = await post;
    return { post: postRes, reload: (await (await reload).json()) as StoredItem[] };
  }

  /** Every entry's visible text and title equal the stored names, in the same order. */
  async expectListMatches(stored: StoredItem[]): Promise<void> {
    const names = stored.map((i) => i.name);
    await expect(this.items).toHaveCount(names.length);
    const texts = await this.items.evaluateAll((els) => els.map((el) => el.textContent));
    expect(texts).toEqual(names);
    const titles = await this.items.evaluateAll((els) => els.map((el) => el.getAttribute("title")));
    expect(titles).toEqual(names);
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
