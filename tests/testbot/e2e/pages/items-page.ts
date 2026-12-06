import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect, getBaseUrl } from "@skyramp/skyramp";

// Address of the app's pages and of its API.
export const baseUrl = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_UI", getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000"));
export const apiUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

/** A name no other run or parallel test uses. */
export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Creates an item through POST /api/items and returns the stored record. */
export async function createItem(request: APIRequestContext, name: string): Promise<{ id: number; name: string }> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  const res = await request.post(`${apiUrl}/api/items`, {
    data: { name },
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  expect(res.status(), `POST /api/items for ${JSON.stringify(name)}`).toBe(201);
  const body = await res.json();
  expect(body.name).toBe(name.trim());
  return body;
}

/** The /items page: its add-item form and the items list. */
export class ItemsPage {
  readonly userStatus: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.nameInput = page.getByTestId("item-name-input");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The list entry whose visible text is exactly this name. */
  item(name: string): Locator {
    return this.items.filter({ hasText: name });
  }

  /** Elements whose hover text (title) is exactly this name. */
  titled(name: string): Locator {
    return this.page.getByTitle(name, { exact: true });
  }

  /** Each rendered list entry's title and visible text, read at one moment. */
  async entries(): Promise<{ title: string | null; text: string }[]> {
    return this.items.evaluateAll((els) => els.map((el) => ({ title: el.getAttribute("title"), text: el.textContent ?? "" })));
  }
}
