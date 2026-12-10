// Page object for /items, and the API calls the items tests seed data with.
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

export type Item = { id: number; name: string; created_at: string };

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set to the app's address`);
  return value.replace(/\/+$/, "");
}

/** Where the pages are served. */
export const uiUrl = (): string => requireEnv(process.env.SKYRAMP_TEST_SERVICE_URL_UI ? "SKYRAMP_TEST_SERVICE_URL_UI" : "SKYRAMP_TEST_BASE_URL");
/** Where the API is served. */
export const apiUrl = (): string => requireEnv("SKYRAMP_TEST_BASE_URL");

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** POST /api/items and return the created item. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${apiUrl()}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as Item;
}

export class ItemsPage {
  readonly rows: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.rows = page.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  /** Resolves with the items of the next GET /api/items the page makes, once the list shows them. */
  async nextListLoad(trigger: () => Promise<unknown>): Promise<Item[]> {
    const response = this.page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
    await trigger();
    const items = (await (await response).json()) as Item[];
    await expect(this.rows).toHaveCount(items.length);
    return items;
  }

  /** Opens /items and returns the items the page listed, as its own GET /api/items returned them. */
  async open(): Promise<Item[]> {
    return this.nextListLoad(() => this.page.goto(`${uiUrl()}/items`));
  }

  /** The row whose visible text is exactly this name. */
  rowNamed(name: string): Locator {
    return this.rows.filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });
  }

  /** [text, title] of every row, in order. */
  async rowTexts(): Promise<[string, string | null][]> {
    return this.rows.evaluateAll((lis) => lis.map((li) => [li.textContent ?? "", li.getAttribute("title")] as [string, string | null]));
  }
}
