// Shared helpers for the Items page tests: the app address, item creation and listing through /api/items,
// and the Items page's elements.
import { expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { APIRequestContext, Page } from "@playwright/test";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

export type Item = { id: number; name: string; created_at: string };

// Every name these tests make holds "tbhover", so the items they leave behind can be found.
export function stamp(): string {
  return `tbhover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export class ItemsPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page);
  }

  list() {
    return this.page.getByTestId("items-list");
  }

  entries() {
    return this.list().getByRole("listitem");
  }

  itemEntries() {
    return this.page.getByTestId("item");
  }

  entryNamed(name: string) {
    return this.entries().filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  entryTitled(name: string) {
    return this.list().getByTitle(name, { exact: true });
  }

  newItemInput() {
    return this.page.getByLabel("New item");
  }

  addItemButton() {
    return this.page.getByRole("button", { name: "Add item" });
  }

  userStatus() {
    return this.page.getByTestId("user-status");
  }

  async open() {
    const loaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.goto(`${baseUrl}/items`);
    await loaded;
  }

  // Titles and texts of the list entries, read together in one pass.
  async rendered(): Promise<{ text: string; title: string; testid: string | null }[]> {
    return this.entries().evaluateAll((els) =>
      els.map((el) => ({ text: el.textContent ?? "", title: (el as HTMLElement).title, testid: el.getAttribute("data-testid") })),
    );
  }

  async addItem(name: string) {
    await this.newItemInput().fill(name);
    const posted = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await this.addItemButton().click();
    return posted;
  }
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
