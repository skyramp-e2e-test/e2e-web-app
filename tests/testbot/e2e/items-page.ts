// Page object for the Items page (/items) and the sign-in that leads to it, shared by the items tests.
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

// Every item these tests create carries this marker, so .skyramp/cleanup/items-hover.sh can find it:
// the app has no API to delete an item.
export function uniqueName(label: string): string {
  return `${label} tb-hover-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function createItemViaApi(request: APIRequestContext, name: string): Promise<{ id: number; name: string }> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status()).toBe(201);
  return res.json();
}

export async function storedItems(request: APIRequestContext): Promise<{ id: number; name: string }[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return res.json();
}

export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

export class ItemsPage {
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly userStatus: Locator;
  readonly navLogin: Locator;

  constructor(readonly page: Page) {
    this.items = page.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
    this.navLogin = page.getByTestId("nav-login");
  }

  /** The list item whose whole text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  async open(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  async signIn(): Promise<void> {
    const { email, password } = credentials();
    await this.page.getByLabel("Email").fill(email);
    await this.page.getByLabel("Password").fill(password);
    await this.page.getByRole("button", { name: "Sign in" }).click();
    await this.page.waitForURL(/\/items$/);
  }

  /** Fills New item, clicks Add item and returns the POST /api/items response. */
  async addItem(name: string) {
    await this.newItemInput.fill(name);
    const response = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await this.addItemButton.click();
    return response;
  }

  /** Hovers the item and returns its title attribute (the native tooltip is not in the DOM). */
  async hoverTitle(item: Locator): Promise<string | null> {
    await item.hover();
    return item.getAttribute("title");
  }

  /** [text, title] of every item in the list, in order. */
  async textsAndTitles(): Promise<[string, string | null][]> {
    return this.items.evaluateAll((els) => els.map((el) => [el.textContent || "", el.getAttribute("title")] as [string, string | null]));
  }
}
