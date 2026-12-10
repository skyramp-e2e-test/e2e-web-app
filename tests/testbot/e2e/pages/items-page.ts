import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

/** The app's address. The package also runs outside Testbot, so an unset address stops the test rather than guessing one. */
export function appUrl(): string {
  const url = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL;
  if (!url) throw new Error("SKYRAMP_TEST_SERVICE_URL_UI (or SKYRAMP_TEST_BASE_URL) is not set: it must name the app under test");
  return url.replace(/\/$/, "");
}

/** A suffix that keeps names unique across runs and workers: items are never deleted. */
export function runId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface StoredItem {
  id: number;
  name: string;
}

/** Creates an item through POST /api/items and returns what the app stored. */
export async function createItem(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${appUrl()}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as StoredItem;
}

/** The names GET /api/items returns, in its order. */
export async function listItemNames(request: APIRequestContext): Promise<string[]> {
  const res = await request.get(`${appUrl()}/api/items`);
  expect(res.status()).toBe(200);
  return ((await res.json()) as StoredItem[]).map((i) => i.name);
}

export class ItemsPage {
  readonly items: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.items = page.getByTestId("item");
    this.nameInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${appUrl()}/items`);
  }

  /** The list item whose whole visible text is `name`, so an earlier run's item sharing a prefix never matches. */
  itemNamed(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Each list item's visible text and title, in list order. */
  async textsAndTitles(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((els) => els.map((el) => ({ text: el.textContent ?? "", title: el.getAttribute("title") })));
  }

  /** Hovers the item named `name` and checks its title is exactly that name and its text is the name too. */
  async expectHoverTitle(name: string): Promise<void> {
    const item = this.itemNamed(name);
    await expect(item).toHaveCount(1);
    await item.hover();
    await expect(item).toHaveAttribute("title", name);
    await expect(item).toHaveJSProperty("textContent", name);
  }
}
