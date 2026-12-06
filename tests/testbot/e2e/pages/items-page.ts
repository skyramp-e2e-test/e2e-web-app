// Page object for /items and the API calls its tests seed and read through.
import { expect, getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { APIRequestContext, Locator, Page } from "@playwright/test";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

/** A value unique to this run; every item name the hover tests make carries it (tbhover-…), so cleanup finds them. */
export const uniqueTag = (): string => `tbhover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export type Item = { id: number; name: string };

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Item;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export class ItemsPage {
  readonly page: Page;
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly items: Locator;

  constructor(page: Page) {
    // Wrap playwright page with Skyramp page
    this.page = newSkyrampPlaywrightPage(page);
    this.userStatus = this.page.getByTestId("user-status");
    this.newItemInput = this.page.getByLabel("New item");
    this.addItemButton = this.page.getByRole("button", { name: "Add item" });
    this.itemError = this.page.getByTestId("item-error");
    this.items = this.page.getByTestId("item");
  }

  async goto(): Promise<void> {
    const loaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.goto(`${baseUrl}/items`);
    await loaded;
  }

  async reload(): Promise<void> {
    const loaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.reload();
    await loaded;
  }

  /** The entry whose visible text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });
  }

  /** Submits the add-item form and returns the POST /api/items request body. */
  async addItem(name: string): Promise<unknown> {
    await this.newItemInput.fill(name);
    const posted = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await this.addItemButton.click();
    return (await posted).request().postDataJSON();
  }

  /** Each entry's visible text and title, in list order. */
  async entries(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((els) => els.map((el) => ({ text: el.textContent ?? "", title: el.getAttribute("title") })));
  }
}

/** Checks the list mirrors GET /api/items: same names in id order (the API may have grown since the page loaded), each title equal to its text. */
export async function expectListMatchesApi(itemsPage: ItemsPage, request: APIRequestContext): Promise<void> {
  const entries = await itemsPage.entries();
  const apiNames = (await listItems(request)).map((i) => i.name);
  expect(entries.map((e) => e.text)).toEqual(apiNames.slice(0, entries.length));
  expect(entries.filter((e) => e.title !== e.text)).toEqual([]);
}
