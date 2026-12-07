// Page object for the app's Items page (/items) and the sign-in page that leads to it.
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect, getBaseUrl } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

/** A name no other run has used, so a test finds its own item by the value it sent. */
export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Creates an item through POST /api/items and checks it was created (201) under the name sent. */
export async function createItem(request: APIRequestContext, name: string): Promise<void> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  expect((await res.json()).name).toBe(name);
}

/** The login the run's environment supplies for the browser tests. */
export function uiLogin(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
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
  readonly navLogin: Locator;
  readonly userStatus: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.navLogin = page.getByTestId("nav-login");
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = page.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The list item whose visible text is exactly `name`. */
  itemNamed(name: string): Locator {
    // The li holds the name as its own text, so it is the element getByText matches.
    return this.list.getByText(name, { exact: true });
  }

  /** The list item whose tooltip (title) is exactly `name`. */
  itemTitled(name: string): Locator {
    return this.page.getByTitle(name, { exact: true });
  }

  /** Every listed item's [title, text], read in one pass. */
  async titlesAndTexts(): Promise<Array<[string | null, string | null]>> {
    return this.items.evaluateAll((els) => els.map((el) => [el.getAttribute("title"), el.textContent]));
  }
}
