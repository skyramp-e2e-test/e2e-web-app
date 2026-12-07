// Page object and API helpers for the Items page (/items) shared by the item-tooltip tests.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

/** Every name these tests create contains this marker, so the cleanup script can find what a stopped run left. */
export const NAME_MARKER = "tb-hover-";

export function uniqueName(label: string): string {
  return `${NAME_MARKER}${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export type ApiItem = { id: number; name: string; created_at: string };

/** POST /api/items with the exact name; asserts the 201 and the name it stored. */
export async function createItem(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as ApiItem;
  expect(item.name).toBe(name);
  return item;
}

export async function listItems(request: APIRequestContext): Promise<ApiItem[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return (await res.json()) as ApiItem[];
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export class ItemsPage {
  readonly page: Page;
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(page: Page) {
    this.page = page;
    this.userStatus = this.page.getByTestId("user-status");
    this.newItemInput = this.page.getByLabel("New item");
    this.addItemButton = this.page.getByRole("button", { name: "Add item" });
    this.itemError = this.page.getByTestId("item-error");
    this.list = this.page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The list entry whose whole text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** [textContent, title] of every listed item, in list order. */
  async textAndTitles(): Promise<[string, string][]> {
    return this.items.evaluateAll((els) => els.map((el) => [el.textContent ?? "", (el as HTMLElement).title] as [string, string]));
  }
}
