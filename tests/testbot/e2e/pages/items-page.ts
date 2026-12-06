// Page object for the Items page (/items) and the items API it renders, shared by the hover tests.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export interface Item {
  id: number;
  name: string;
}

function authHeaders(): Record<string, string> {
  return process.env.SKYRAMP_TEST_TOKEN ? { Authorization: `Bearer ${process.env.SKYRAMP_TEST_TOKEN}` } : {};
}

/** A name unique to this run, padded with "x" to `length` characters when given. */
export function uniqueName(prefix: string, length?: number): string {
  const base = `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return length ? `${base} `.padEnd(length, "x") : base;
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status(), `POST /api/items for ${name}`).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export class ItemsPage {
  readonly list: Locator;
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.items = page.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  /** Opens /items and returns the items the page's own GET /api/items answered with, once they are rendered. */
  async open(): Promise<Item[]> {
    const loaded = this.page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
    await this.page.goto(`${baseUrl}/items`);
    const items = (await (await loaded).json()) as Item[];
    await expect(this.items).toHaveCount(items.length);
    return items;
  }

  /** The list item whose visible text is exactly `name`. */
  item(name: string): Locator {
    return this.list.getByText(name, { exact: true });
  }

  /** Each list item's text and title, in list order. */
  async textsAndTitles(): Promise<{ text: string | null; title: string | null }[]> {
    return this.items.evaluateAll((els) => els.map((el) => ({ text: el.textContent, title: el.getAttribute("title") })));
  }

  /** Waits until every list item has a title equal to its own text. */
  async expectEveryTitleEqualsText(): Promise<void> {
    await expect
      .poll(async () => (await this.textsAndTitles()).filter((e) => e.title !== e.text))
      .toEqual([]);
  }
}
