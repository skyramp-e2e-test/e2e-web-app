// Page object for /items and the API calls the Items tests share.
import type { APIRequestContext, Locator, Page } from "@playwright/test";

export const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type Item = { id: number; name: string; created_at: string };

/** A suffix unique to this test run, so the names a test sends are its own. */
export function runId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** POST /api/items; returns the stored item (201). */
export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  if (res.status() !== 201) throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  return (await res.json()) as Item;
}

/** GET /api/items, in the order the API gives (by id). */
export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  if (res.status() !== 200) throw new Error(`GET /api/items answered ${res.status()}`);
  return (await res.json()) as Item[];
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
  readonly list: Locator;
  readonly entries: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.entries = this.list.getByTestId("item");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The list entry whose visible text is exactly `name`. */
  entry(name: string): Locator {
    return this.entries.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** The current title and text of every entry, in list order. */
  async readEntries(): Promise<{ title: string | null; text: string | null }[]> {
    return this.entries.evaluateAll((els) =>
      els.map((el) => ({ title: el.getAttribute("title"), text: el.textContent })),
    );
  }

  /** The title and text of the entry the list shows last (the list's order is by id). */
  async lastEntry(): Promise<{ title: string | null; text: string | null } | undefined> {
    return (await this.readEntries()).at(-1);
  }

  /** How many <b> elements the entry named `name` holds (0 when its name is shown as plain text). */
  async boldElementsIn(name: string): Promise<number> {
    return this.entry(name).evaluate((el) => el.getElementsByTagName("b").length);
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
