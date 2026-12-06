// Page objects for the app's /login and /items pages, shared by the Items hover tests.
import type { Locator, Page } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

export interface StoredItem {
  id: number;
  name: string;
}

/** A value unique to this test run, for item names: the items API keeps every row and offers no delete. */
export function uniqueSuffix(): string {
  return `hover-tb-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** The sign-in account the run provides; read from the environment only. */
export function uiCredentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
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
    await this.page.goto("/login");
  }

  async signInAs(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
  }
}

export class ItemsPage {
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
  }

  /** Opens /items and waits until the list loadItems renders matches what GET /api/items held when it loaded. */
  async goto(): Promise<void> {
    const loaded = this.page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
    await this.page.goto("/items");
    const items = (await (await loaded).json()) as StoredItem[];
    await expect(this.items).toHaveCount(items.length);
  }

  /** The li whose text is the given item name (names are unique to the test that made them). */
  item(name: string): Locator {
    return this.items.filter({ hasText: name });
  }

  /** Fills New item and clicks Add item; returns the POST /api/items request and its response. */
  async add(name: string) {
    await this.newItem.fill(name);
    const posted = this.page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    await this.addItem.click();
    return posted;
  }

  /** GET /api/items from the page, with its cookies. */
  async storedItems(): Promise<StoredItem[]> {
    const res = await this.page.request.get("/api/items");
    expect(res.status()).toBe(200);
    return (await res.json()) as StoredItem[];
  }

  /** Every li's title and text, in list order. */
  async titlesAndTexts(): Promise<{ title: string | null; text: string | null }[]> {
    return this.items.evaluateAll((els) =>
      els.map((el) => ({ title: el.getAttribute("title"), text: el.textContent })),
    );
  }
}
