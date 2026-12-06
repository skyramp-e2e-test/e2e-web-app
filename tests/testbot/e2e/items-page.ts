// Page object for the Items page (/items) and the item API calls its tests share.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

export interface ApiItem {
  id: number;
  name: string;
  created_at: string;
}

/** A suffix unique to this test run, so the items a test creates are found by the names it sent. */
export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Creates an item through POST /api/items and returns what the app stored. */
export async function createItem(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as ApiItem;
}

export class ItemsPage {
  readonly page: Page;
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly itemsList: Locator;
  readonly items: Locator;

  constructor(page: Page) {
    // Wrap the Playwright page with the Skyramp page.
    this.page = newSkyrampPlaywrightPage(page);
    this.userStatus = this.page.getByTestId("user-status");
    this.newItemInput = this.page.getByLabel("New item");
    this.addItemButton = this.page.getByRole("button", { name: "Add item" });
    this.itemError = this.page.getByTestId("item-error");
    this.itemsList = this.page.getByTestId("items-list");
    this.items = this.itemsList.getByTestId("item");
  }

  /** Opens /items and returns the items the page itself loaded from GET /api/items. */
  async open(): Promise<ApiItem[]> {
    const loaded = this.page.waitForResponse(
      (r: Response) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
    await this.page.goto(`${baseUrl}/items`);
    const res = await loaded;
    expect(res.status()).toBe(200);
    const items = (await res.json()) as ApiItem[];
    await expect(this.items).toHaveCount(items.length);
    return items;
  }

  /** The list item showing exactly this name. */
  item(name: string): Locator {
    return this.items.filter({ hasText: name });
  }

  /** The list item whose hover title is exactly this name. */
  itemByTitle(name: string): Locator {
    return this.itemsList.getByTitle(name, { exact: true });
  }

  /** title and visible text of every listed item, in list order. */
  async titlesAndTexts(): Promise<{ title: string | null; text: string | null }[]> {
    return this.items.evaluateAll((els) =>
      els.map((el) => ({ title: el.getAttribute("title"), text: el.textContent })),
    );
  }
}
