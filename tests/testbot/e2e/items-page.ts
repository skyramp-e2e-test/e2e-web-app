// Page object for the Items page (/items) and the item-count text it shows.
import type { Page, Response } from "@playwright/test";
import { getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

/** The text the Items page must show for n items: "1 item", otherwise "<n> items". */
export function countText(n: number): string {
  return n === 1 ? "1 item" : `${n} items`;
}

/** A unique item name for this run, so a test finds its own item by the value it sent. */
export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

const isItemsGet = (r: Response) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET";
const isItemsPost = (r: Response) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST";

export class ItemsPage {
  readonly page: Page;

  constructor(page: Page) {
    // Wrap the Playwright page with the Skyramp page.
    this.page = newSkyrampPlaywrightPage(page) as Page;
  }

  get count() { return this.page.getByTestId("item-count"); }
  get rows() { return this.page.getByTestId("items-list").getByTestId("item"); }
  get nameInput() { return this.page.getByLabel("New item"); }
  get addButton() { return this.page.getByRole("button", { name: "Add item" }); }
  get error() { return this.page.getByTestId("item-error"); }
  get userStatus() { return this.page.getByTestId("user-status"); }

  /** Resolves with the next GET /api/items the page makes and the items it answered. */
  async nextItemsLoad(): Promise<Array<{ id: number; name: string }>> {
    const res = await this.page.waitForResponse(isItemsGet);
    return res.json();
  }

  nextItemsPost(): Promise<Response> {
    return this.page.waitForResponse(isItemsPost);
  }

  /** Opens /items and returns the items the page loaded. */
  async open(): Promise<Array<{ id: number; name: string }>> {
    const loaded = this.nextItemsLoad();
    await this.page.goto(`${baseUrl}/items`);
    return loaded;
  }

  /** Reloads /items and returns the items the page loaded. */
  async reload(): Promise<Array<{ id: number; name: string }>> {
    const loaded = this.nextItemsLoad();
    await this.page.reload();
    return loaded;
  }
}
