import { expect, type Locator, type Page, type Response } from "@playwright/test";
import { getBaseUrl } from "@skyramp/skyramp";

export type StoredItem = { id: number; name: string; created_at: string };

/** Where the app's pages and its API are served. */
export const appUrl = (
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000")
).replace(/\/$/, "");

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Creates an item through POST /api/items and returns it as the API stored it. */
export async function createItem(page: Page, name: string): Promise<StoredItem> {
  const res = await page.request.post(`${appUrl}/api/items`, { data: { name } });
  expect(res.status(), `POST /api/items ${JSON.stringify(name)}`).toBe(201);
  return (await res.json()) as StoredItem;
}

/** The Items page (/items): the add-item form and the list of items. */
export class ItemsPage {
  readonly userStatus: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.nameInput = page.getByTestId("item-name-input");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.items = page.getByTestId("item");
  }

  /** The list entry whose whole text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Waits for the page's own GET /api/items and returns the items it was given to render. */
  waitForItemsLoad(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
  }

  /** Opens /items and returns the items the page loaded from GET /api/items. */
  async goto(): Promise<StoredItem[]> {
    const loaded = this.waitForItemsLoad();
    await this.page.goto(`${appUrl}/items`);
    return (await (await loaded).json()) as StoredItem[];
  }

  /** Types `name` into New item and submits it; returns the POST /api/items response it sent. */
  async add(name: string): Promise<Response> {
    await this.nameInput.fill(name);
    const posted = this.page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    await this.addButton.click();
    return posted;
  }
}
