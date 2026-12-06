// Page object for the sign-in and Items pages, shared by the items hover tests.
import { expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Locator, Page } from "@playwright/test";

export const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type StoredItem = { id: number; name: string; created_at: string };

/** Every name these tests make holds this marker, so .skyramp/cleanup/delete-hover-items.sh can find them. */
export function runTag(): string {
  return `tbhover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function uiCredentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

export class ItemsPage {
  readonly page: Page;
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page) as Page;
    this.email = this.page.getByLabel("Email");
    this.password = this.page.getByLabel("Password");
    this.signIn = this.page.getByRole("button", { name: "Sign in" });
    this.userStatus = this.page.getByTestId("user-status");
    this.list = this.page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.newItem = this.page.getByLabel("New item");
    this.addItem = this.page.getByRole("button", { name: "Add item" });
    this.error = this.page.getByTestId("item-error");
  }

  /** Signs in through /login and waits for the Items page it redirects to. */
  async signInAs(username: string, password: string): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
    await this.email.fill(username);
    await this.password.fill(password);
    await this.signIn.click();
    await this.page.waitForURL(/\/items$/);
    await expect(this.userStatus).toHaveText(`Signed in as ${username}`);
  }

  async open(): Promise<void> {
    const { username, password } = uiCredentials();
    await this.signInAs(username, password);
  }

  /** The list item showing exactly this name. */
  itemNamed(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  async storedItems(): Promise<StoredItem[]> {
    const res = await this.page.request.get(`${baseUrl}/api/items`);
    expect(res.status()).toBe(200);
    return (await res.json()) as StoredItem[];
  }

  /** Texts and titles of every rendered item, in page order. */
  async rendered(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((lis) =>
      lis.map((li) => ({ text: li.textContent ?? "", title: li.getAttribute("title") })),
    );
  }

  /** Waits until the rendered list is one li per stored item, in id order, text and title both the stored name. */
  async expectListMatchesApi(): Promise<void> {
    const stored = await this.storedItems();
    await expect
      .poll(() => this.rendered())
      .toEqual(stored.map((i) => ({ text: i.name, title: i.name })));
  }

  /** Waits until the last rendered item (the list is in id order) has this name as its text and its title. */
  async expectLastRendered(name: string): Promise<void> {
    await expect.poll(async () => (await this.rendered()).at(-1)).toEqual({ text: name, title: name });
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
