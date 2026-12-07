// Page objects for the app's /login and /items pages, shared by the Testbot browser tests.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { getBaseUrl } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

/** A name no other run or test has used: the app does not keep item names unique, so tests find items by it. */
export function uniqueSuffix(): string {
  return `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
}

/** Creates an item through POST /api/items and returns the name the server stored. */
export async function createItem(request: APIRequestContext, name: string): Promise<{ id: number; name: string }> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  if (res.status() !== 201) throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  return res.json();
}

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

export class ItemsPage {
  readonly userStatus: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly rows: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.rows = page.getByTestId("item");
  }

  /** Opens /items and waits for the list it loads from GET /api/items. */
  async goto(): Promise<void> {
    const loaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.goto(`${baseUrl}/items`);
    await loaded;
  }

  /** The row of the item with this name. */
  row(name: string): Locator {
    return this.rows.filter({ hasText: name });
  }

  /** Types the name into New item, clicks Add item and returns the POST /api/items response. */
  async add(name: string): Promise<Response> {
    await this.newItem.fill(name);
    const posted = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await this.addItem.click();
    return posted;
  }

  /** Each row's title and visible text, as the page has them. */
  async titlesAndTexts(): Promise<{ title: string | null; text: string | null }[]> {
    return this.rows.evaluateAll((lis) => lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })));
  }
}
