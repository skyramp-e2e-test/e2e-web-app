import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { getBaseUrl } from "@skyramp/skyramp";

/** The app the tests drive; pages and API share one origin. */
export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Page object for /items (public/items.html). */
export class ItemsPage {
  readonly heading: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly emptyMessage: Locator;
  readonly list: Locator;
  readonly rows: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole("heading", { name: "Items", exact: true });
    this.nameInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.emptyMessage = page.getByTestId("items-empty");
    this.list = page.getByTestId("items-list");
    this.rows = this.list.getByTestId("item");
  }

  /** The list row whose whole text is `name`. */
  row(name: string): Locator {
    return this.rows.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Opens /items and waits for the page's own GET /api/items to answer. */
  async open(): Promise<void> {
    const listed = this.waitForList();
    await this.page.goto(`${baseUrl}/items`);
    await listed;
  }

  waitForList() {
    return this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
  }

  waitForAdd() {
    return this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
  }

  /** Answers the page's GET /api/items with an empty list: every time, or only the first `times`. */
  async stubEmptyList(times?: number): Promise<void> {
    await this.page.route(
      (url) => url.pathname === "/api/items",
      async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
      },
      times === undefined ? undefined : { times },
    );
  }
}

/** Creates an item through the API (test setup). The app has no route to delete items. */
export async function createItem(request: APIRequestContext, name: string) {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  if (res.status() !== 201) throw new Error(`POST /api/items gave ${res.status()}: ${await res.text()}`);
  return (await res.json()) as { id: number; name: string };
}

export const uniqueName = (prefix: string) => `${prefix} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
