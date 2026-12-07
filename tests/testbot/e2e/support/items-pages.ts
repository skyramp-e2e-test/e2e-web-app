// Page objects and API helpers for the app's Login and Items pages.
import type { APIRequestContext, Locator, Page } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

/** Headers for calls to the app's API; the bearer token is sent when the run supplies one. */
export function apiHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export interface Item {
  id: number;
  name: string;
}

export async function createItem(request: APIRequestContext, name: string) {
  return request.post(`${appUrl}/api/items`, { data: { name }, headers: apiHeaders() });
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${appUrl}/api/items`, { headers: apiHeaders() });
  return (await res.json()) as Item[];
}

/** Reads a login from the run's environment: SKYRAMP_UI_USERNAME / SKYRAMP_UI_PASSWORD. */
export function uiLogin(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.signIn = page.getByRole("button", { name: "Sign in" });
  }

  async signInAs(username: string, password: string) {
    await this.email.fill(username);
    await this.password.fill(password);
    await this.signIn.click();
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
    this.rows = this.list.getByTestId("item");
  }

  async open() {
    await this.page.goto(`${appUrl}/items`);
  }

  /** The row whose whole text is exactly `name`. */
  row(name: string): Locator {
    return this.rows.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Each rendered row's textContent and title, in page order. */
  async rowsTextAndTitle(): Promise<{ text: string | null; title: string | null }[]> {
    return this.rows.evaluateAll((els) =>
      els.map((e) => ({ text: e.textContent, title: e.getAttribute("title") })),
    );
  }
}
