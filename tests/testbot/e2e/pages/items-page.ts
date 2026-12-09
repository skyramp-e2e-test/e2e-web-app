import type { Locator, Page, Response } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export type Item = { id: number; name: string; created_at: string };

/** The app's address, from SKYRAMP_TEST_BASE_URL only: a default would quietly test the wrong place. */
export function appUrl(): string {
  const url = process.env.SKYRAMP_TEST_BASE_URL;
  if (!url) throw new Error("SKYRAMP_TEST_BASE_URL is not set: it must name the app these tests run against");
  return url.replace(/\/$/, "");
}

/** The text the Items page should show for a number of items. */
export function countText(n: number): string {
  return n === 1 ? "1 item" : `${n} items`;
}

/** A name unique to this run, which .skyramp/cleanup/delete-item-count-items.sh also finds. */
export function uniqueItemName(label: string): string {
  return `tb-item-count-${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

export class ItemsPage {
  readonly page: Page;
  readonly count: Locator;
  readonly userStatus: Locator;
  readonly items: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page);
    this.count = this.page.getByTestId("item-count");
    this.userStatus = this.page.getByTestId("user-status");
    this.items = this.page.getByTestId("item");
    this.nameInput = this.page.getByLabel("New item");
    this.addButton = this.page.getByRole("button", { name: "Add item" });
    this.error = this.page.getByTestId("item-error");
  }

  /** Waits for the page's next GET /api/items answer. */
  nextItemsLoad(): Promise<Response> {
    return this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  }

  /** Opens /items and returns the items its own GET /api/items received. */
  async open(): Promise<Item[]> {
    const load = this.nextItemsLoad();
    await this.page.goto(`${appUrl()}/items`);
    const res = await load;
    return res.ok() ? ((await res.json()) as Item[]) : [];
  }

  /** Stubs GET /api/items in this page only. */
  async stubItems(status: number, body: unknown): Promise<void> {
    await this.page.route("**/api/items", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) })
        : route.continue(),
    );
  }

  /** Fills and submits the add form; returns the POST /api/items response. */
  async add(name: string): Promise<Response> {
    await this.nameInput.fill(name);
    const post = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await this.addButton.click();
    return post;
  }
}
