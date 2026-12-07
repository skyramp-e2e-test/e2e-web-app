// Page object for /items and the API calls its tests use to seed items.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type StoredItem = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Creates an item through POST /api/items and returns what the API stored. */
export async function createItem(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name }, headers: authHeaders() });
  if (res.status() !== 201) throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  return (await res.json()) as StoredItem;
}

/** Matches text that is exactly `value`. */
export function exactly(value: string): RegExp {
  return new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
}

export class ItemsPage {
  readonly items: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly userStatus: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.items = page.getByTestId("item");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.userStatus = page.getByTestId("user-status");
    this.error = page.getByTestId("item-error");
  }

  /** The list item whose whole text is `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: exactly(name) });
  }

  /** The list item whose hover title is `name`. */
  itemWithTitle(name: string): Locator {
    return this.page.locator(`[data-testid="item"][title=${JSON.stringify(name)}]`);
  }

  private waitForList(): Promise<Response> {
    return this.page.waitForResponse((r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items");
  }

  /** Opens /items and returns the items list GET /api/items gave the page to render. */
  async open(): Promise<StoredItem[]> {
    const listed = this.waitForList();
    await this.page.goto(`${appUrl}/items`);
    return (await (await listed).json()) as StoredItem[];
  }

  /** Adds an item through the form; returns the POST response and the list the page reloaded after it. */
  async add(name: string): Promise<{ posted: Response; listed: StoredItem[] }> {
    await this.newItem.fill(name);
    const posted = this.page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items");
    const listed = this.waitForList();
    await this.addItem.click();
    const post = await posted;
    return { posted: post, listed: (await (await listed).json()) as StoredItem[] };
  }

  /** Each rendered item's text and title, in page order. */
  rendered(): Promise<{ text: string; title: string }[]> {
    return this.items.evaluateAll((els) => els.map((el) => ({ text: el.textContent ?? "", title: (el as HTMLElement).title })));
  }
}
