// Page object for the app's /login and /items pages, shared by the hover-title browser tests.
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { checkRequestPayload, expect } from "@skyramp/skyramp";

export const baseUrl = (
  process.env.SKYRAMP_TEST_SERVICE_URL_UI ||
  process.env.SKYRAMP_TEST_BASE_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

/** Marker in every item name these tests create, so a cleanup can find them (.skyramp/cleanup). */
export const runToken = (): string =>
  `hovere2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export interface Item {
  id: number;
  name: string;
}

/** The browser login the run provides, read from the environment. */
export function uiCredentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

/** Creates an item through POST /api/items and returns what the app stored. */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

export class LoginPage {
  constructor(readonly page: Page) {}

  readonly email = (): Locator => this.page.getByLabel("Email");
  readonly password = (): Locator => this.page.getByLabel("Password");
  readonly signIn = (): Locator => this.page.getByRole("button", { name: "Sign in" });

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }

  async signInAs(email: string, password: string): Promise<void> {
    await this.email().fill(email);
    await this.password().fill(password);
    await this.signIn().click();
    await this.page.waitForURL(`${baseUrl}/items`);
  }
}

export class ItemsPage {
  constructor(readonly page: Page) {}

  readonly userStatus = (): Locator => this.page.getByTestId("user-status");
  readonly list = (): Locator => this.page.getByTestId("items-list");
  readonly rows = (): Locator => this.list().getByTestId("item");
  readonly newItem = (): Locator => this.page.getByLabel("New item");
  readonly addItem = (): Locator => this.page.getByRole("button", { name: "Add item" });
  readonly error = (): Locator => this.page.getByTestId("item-error");

  /** The row whose text is exactly this item name. */
  readonly row = (name: string): Locator =>
    this.rows().filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });

  /** Opens /items and returns the items the page itself loaded from GET /api/items. */
  async goto(): Promise<Item[]> {
    const loaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.page.goto(`${baseUrl}/items`);
    const items = (await (await loaded).json()) as Item[];
    await expect(this.rows()).toHaveCount(items.length);
    return items;
  }

  /** Reloads /items and returns the items the page loaded. */
  async reload(): Promise<Item[]> {
    const loaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.page.reload();
    const items = (await (await loaded).json()) as Item[];
    await expect(this.rows()).toHaveCount(items.length);
    return items;
  }

  /**
   * Submits the Add item form with this value, checks the request body it sends, and returns the
   * items the page re-loaded after the add (no page reload).
   */
  async add(value: string): Promise<{ created: Item; items: Item[] }> {
    await this.newItem().fill(value);
    const posted = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
    const reloaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.addItem().click();
    const post = await posted;
    checkRequestPayload(post.request().postDataJSON(), { name: value });
    expect(post.status()).toBe(201);
    const created = (await post.json()) as Item;
    const items = (await (await reloaded).json()) as Item[];
    await expect(this.rows()).toHaveCount(items.length);
    return { created, items };
  }

  /** Each row's [text, title], in page order, after hovering every row. */
  async rowTextsAndTitles(): Promise<Array<[string, string | null]>> {
    const out: Array<[string, string | null]> = [];
    // Page order is what callers compare, so the rows are read in the order the list shows them.
    for (const row of await this.rows().all()) {
      await row.hover();
      out.push([(await row.textContent()) ?? "", await row.getAttribute("title")]);
    }
    return out;
  }
}
