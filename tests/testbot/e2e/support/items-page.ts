import { expect, type APIRequestContext, type Locator, type Page, type Response } from "@playwright/test";

/** The app's address: the pages and the API are served by the same Express app. */
export const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

/** A suffix that keeps the names a run creates unique, so a test finds its own items. */
export function uniqueId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export interface StoredItem {
  id: number;
  name: string;
}

/** POST /api/items; returns the item as the server stored it. */
export async function createItem(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status(), `POST /api/items ${name.slice(0, 40)}`).toBe(201);
  return (await res.json()) as StoredItem;
}

/** GET /api/items, in the order the server returns them (by id). */
export async function listItems(request: APIRequestContext): Promise<StoredItem[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return (await res.json()) as StoredItem[];
}

/** The Items page (/items): the add-item form and the items list. */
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

  async goto(): Promise<void> {
    const loaded = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET"
    );
    await this.page.goto(`${baseUrl}/items`);
    await loaded;
  }

  /** The list entry whose text is exactly `name`. */
  item(name: string): Locator {
    return this.items.getByText(name, { exact: true });
  }

  /** Fills New item, clicks Add item, and returns the POST /api/items response. */
  async addItem(name: string): Promise<Response> {
    await this.newItemInput.fill(name);
    const posted = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
    );
    await this.addItemButton.click();
    return posted;
  }

  /** Each listed item's text and title attribute, in list order. */
  async readItems(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((els) =>
      els.map((el) => ({ text: el.textContent ?? "", title: el.getAttribute("title") }))
    );
  }
}

/** The Login page (/login). */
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

  async signInAs(username: string, password: string): Promise<void> {
    await this.email.fill(username);
    await this.password.fill(password);
    await this.signIn.click();
  }
}
