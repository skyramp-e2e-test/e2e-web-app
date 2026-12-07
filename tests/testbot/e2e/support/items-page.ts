// Page object and fixture for the Items page (/items), shared by the Items browser tests.
import { test as base, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page, Response, Route } from "@playwright/test";

// The app serves both its pages and its API.
export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";
export const pagesUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || appUrl;

export const EMPTY_MESSAGE = "No items yet";

/** A name unique to this run, so the test finds its own rows among other tests' data. */
export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    page.setDefaultTimeout(15000);
    // Wrap the Playwright page with the Skyramp page.
    await use(newSkyrampPlaywrightPage(page));
  },
});
export { expect };

const isItemsList = (r: Response) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items";
const isItemsAdd = (r: Response) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items";

export class ItemsPage {
  constructor(readonly page: Page) {}

  get heading() { return this.page.getByRole("heading", { level: 1, name: "Items" }); }
  get nameInput() { return this.page.getByLabel("New item"); }
  get addButton() { return this.page.getByRole("button", { name: "Add item" }); }
  get error() { return this.page.getByTestId("item-error"); }
  get emptyMessage() { return this.page.getByTestId("items-empty"); }
  get list() { return this.page.getByTestId("items-list"); }
  get rows() { return this.list.getByTestId("item"); }
  row(name: string) { return this.list.getByTestId("item").filter({ hasText: name }); }

  /** Answers the page's GET /api/items with an empty list; POST goes to the app. Undo with unstubList(). */
  async stubEmptyList(): Promise<void> {
    await this.page.route("**/api/items", (route: Route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 200, contentType: "application/json", body: "[]" })
        : route.fallback());
  }

  async unstubList(): Promise<void> {
    await this.page.unroute("**/api/items");
  }

  /** Opens /items and returns the item names the page's own GET /api/items received. */
  async open(): Promise<string[]> {
    const listed = this.page.waitForResponse(isItemsList);
    await this.page.goto(`${pagesUrl}/items`);
    return namesOf(await listed);
  }

  async reload(): Promise<string[]> {
    const listed = this.page.waitForResponse(isItemsList);
    await this.page.reload();
    return namesOf(await listed);
  }

  /**
   * Adds an item through the form, checks the POST body sent, and returns the POST status
   * and, when the page reloads its list afterwards, the names that GET received.
   */
  async add(name: string): Promise<{ status: number; listed?: string[] }> {
    await this.nameInput.fill(name);
    const posted = this.page.waitForResponse(isItemsAdd);
    const relisted = this.page.waitForResponse(isItemsList).catch(() => undefined);
    await this.addButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    if (!response.ok()) return { status: response.status() };
    const listResponse = await relisted;
    return { status: response.status(), listed: listResponse ? await namesOf(listResponse) : undefined };
  }
}

async function namesOf(response: Response): Promise<string[]> {
  const body = await response.json();
  return (body as Array<{ name: string }>).map((item) => item.name);
}
