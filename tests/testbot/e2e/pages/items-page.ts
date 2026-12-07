import { expect, type APIRequestContext, type Locator, type Page, type Response } from "@playwright/test";

export const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

const apiBaseUrl = process.env.SKYRAMP_TEST_BASE_URL || process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

/** A tag unique to this test run, so each test finds the items it made by their names. */
export function uniqueTag(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export interface StoredItem {
  id: number;
  name: string;
  created_at: string;
}

/** Creates an item through POST /api/items and returns the stored item. */
export async function createItemViaApi(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${apiBaseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status(), `POST /api/items for ${name.slice(0, 40)}`).toBe(201);
  return (await res.json()) as StoredItem;
}

/** Reads GET /api/items. */
export async function listItemsViaApi(request: APIRequestContext): Promise<StoredItem[]> {
  const res = await request.get(`${apiBaseUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return (await res.json()) as StoredItem[];
}

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.submit = page.getByRole("button", { name: "Sign in" });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }
}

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

  /** Opens /items and waits for the list the page loads from GET /api/items. */
  async goto(): Promise<void> {
    const loaded = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await this.page.goto(`${baseUrl}/items`);
    await loaded;
  }

  /** The list item whose hover text (title) is exactly `name`. */
  itemWithTitle(name: string): Locator {
    return this.list.getByTitle(name, { exact: true });
  }

  /** Fills New item and clicks Add item; returns the POST /api/items response. */
  async addItem(name: string): Promise<Response> {
    await this.newItemInput.fill(name);
    const posted = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await this.addItemButton.click();
    return posted;
  }

  /** The title and text of every listed item, read in one pass. */
  async titlesAndTexts(): Promise<{ title: string | null; text: string | null }[]> {
    return this.items.evaluateAll((els) =>
      els.map((el) => ({ title: el.getAttribute("title"), text: el.textContent })),
    );
  }

  /** Titles of every listed item, in list order. */
  async titles(): Promise<(string | null)[]> {
    return this.items.evaluateAll((els) => els.map((el) => el.getAttribute("title")));
  }
}
