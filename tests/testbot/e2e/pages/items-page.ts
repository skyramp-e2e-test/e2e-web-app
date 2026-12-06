import type { APIRequestContext, Locator, Page } from "@playwright/test";

export const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";
export const apiUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type ApiItem = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** A name no other test or earlier run has used: the app keeps every item it is given. */
export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** POST /api/items {name}; returns the created item. */
export async function createItem(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post(`${apiUrl}/api/items`, { data: { name }, headers: authHeaders() });
  if (res.status() !== 201) throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  return (await res.json()) as ApiItem;
}

/** The Items page (/items). */
export class ItemsPage {
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  /** Opens /items and returns the items the page rendered from its own GET /api/items. */
  async open(): Promise<ApiItem[]> {
    const loaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.page.goto(`${baseUrl}/items`);
    return (await (await loaded).json()) as ApiItem[];
  }

  /** The list entry whose visible text is exactly `name`. */
  item(name: string): Locator {
    const exact = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return this.items.filter({ hasText: new RegExp(`^${exact}$`) });
  }

  /** [text, title] of every list entry, in page order. */
  async textsAndTitles(): Promise<[string, string | null][]> {
    return this.items.evaluateAll((els) =>
      els.map((el) => [el.textContent ?? "", el.getAttribute("title")] as [string, string | null]),
    );
  }
}

/** The sign-in page (/login). */
export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.signIn = page.getByRole("button", { name: "Sign in" });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }
}
