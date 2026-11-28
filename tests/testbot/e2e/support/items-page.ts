// Page object for the Items page (/items) and the API calls its tests make.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";

export const appBaseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type Item = { id: number; name: string; created_at: string };

/** A name no earlier run has used, so a test finds its own item in the shared list. */
export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

export class ItemsPage {
  readonly heading: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly error: Locator;
  readonly emptyMessage: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole("heading", { level: 1 });
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.emptyMessage = page.getByTestId("items-empty");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  item(name: string): Locator {
    return this.items.filter({ hasText: name });
  }

  /** Opens /items and returns the GET /api/items response the page loaded its list from. */
  async open(): Promise<Response> {
    const loaded = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await this.page.goto(`${appBaseUrl}/items`);
    return loaded;
  }

  /**
   * The shared database is never empty (the health check adds an item and the app has no delete route), so the
   * empty state is reached by answering only the page's first GET /api/items with []; every later request,
   * the POST and the list reload after it included, reaches the real server.
   */
  async answerFirstListWithNoItems(): Promise<void> {
    let answered = false;
    await this.page.route("**/api/items", async (route) => {
      if (!answered && route.request().method() === "GET") {
        answered = true;
        await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
        return;
      }
      await route.fallback();
    });
  }

  /** Types a name and clicks Add item; returns the POST /api/items response. */
  async add(name: string): Promise<Response> {
    await this.newItemInput.fill(name);
    const posted = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
    await this.addItemButton.click();
    return posted;
  }
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${appBaseUrl}/api/items`, { data: { name } });
  if (res.status() !== 201) throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  return res.json();
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${appBaseUrl}/api/items`);
  if (res.status() !== 200) throw new Error(`GET /api/items answered ${res.status()}: ${await res.text()}`);
  return res.json();
}
