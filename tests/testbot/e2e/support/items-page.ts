// Page objects and API helpers for the Login and Items pages, shared by the items hover tests.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = (
  process.env.SKYRAMP_TEST_SERVICE_URL_UI ||
  process.env.SKYRAMP_TEST_BASE_URL ||
  process.env.SKYRAMP_TEST_SERVICE_URL_APP ||
  "http://localhost:3000"
).replace(/\/$/, "");

export interface ItemRow {
  id: number;
  name: string;
  created_at: string;
}

/** Sign-in credentials, read from the environment by name. */
export function uiCredentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

/** Wraps the page with the Skyramp page wrapper the Testbot tests use. */
export function skyrampPage(page: Page): Page {
  page.setDefaultTimeout(15000);
  return newSkyrampPlaywrightPage(page);
}

export async function createItem(request: APIRequestContext, name: string): Promise<ItemRow> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as ItemRow;
}

export async function listItems(request: APIRequestContext): Promise<ItemRow[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as ItemRow[];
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

  async signInAs(username: string, password: string): Promise<void> {
    await this.email.fill(username);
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

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The listed item whose visible text is `name` (names the tests make are unique to the run). */
  item(name: string): Locator {
    return this.items.filter({ hasText: name });
  }

  /** Waits until the list holds at least `count` items (items are only ever appended). */
  async waitForAtLeast(count: number): Promise<void> {
    await expect.poll(() => this.items.count()).toBeGreaterThanOrEqual(count);
  }

  /** Submits the Add item form and returns the POST /api/items response. */
  async add(name: string): Promise<Response> {
    await this.newItem.fill(name);
    const posted = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST"
    );
    await this.addItem.click();
    return posted;
  }

  /** The [text, title] of every listed item, in list order. */
  async textAndTitles(): Promise<Array<[string, string | null]>> {
    return this.items.evaluateAll((lis) =>
      lis.map((li) => [li.textContent ?? "", li.getAttribute("title")] as [string, string | null])
    );
  }
}
