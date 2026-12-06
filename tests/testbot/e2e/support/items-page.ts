// Page object for /items (public/items.html) and the item API calls its tests seed with.
import { expect, newSkyrampPlaywrightPage, test as base } from "@skyramp/skyramp";
import type { APIRequestContext, Locator, Page } from "@playwright/test";

export const baseUrl = (
  process.env.SKYRAMP_TEST_SERVICE_URL_UI ||
  process.env.SKYRAMP_TEST_BASE_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

export const apiUrl = (process.env.SKYRAMP_TEST_BASE_URL || baseUrl).replace(/\/$/, "");

/** Playwright's test with the page wrapped by Skyramp's page wrapper. */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    await use(newSkyrampPlaywrightPage(page) as Page);
  },
});
export { expect };

/** A name no other test or run uses, so a test finds exactly the item it made. */
export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface Item {
  id: number;
  name: string;
}

/** POST /api/items and return the stored item. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${apiUrl}/api/items`, { data: { name } });
  expect(res.status(), `POST /api/items ${JSON.stringify(name)}`).toBe(201);
  return (await res.json()) as Item;
}

export class ItemsPage {
  readonly list: Locator;
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  /** Opens /items and returns the items the page itself loaded from GET /api/items. */
  async open(): Promise<Item[]> {
    const loaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.page.goto(`${baseUrl}/items`);
    return (await (await loaded).json()) as Item[];
  }

  /** Reloads /items and returns the items the page loaded. */
  async reload(): Promise<Item[]> {
    const loaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.page.reload();
    return (await (await loaded).json()) as Item[];
  }

  /** The list item whose whole text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Each rendered li's text and title, read at one moment. */
  async textsAndTitles(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((els) =>
      els.map((el) => ({ text: el.textContent ?? "", title: el.getAttribute("title") })),
    );
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
