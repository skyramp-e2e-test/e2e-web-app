// Page object for /items, the Items page (public/items.html).
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

// Every item these tests create holds this marker, so .skyramp/cleanup can find and remove them.
export const hoverItemMarker = "testbot-hover-";

export function uniqueItemName(label: string): string {
  return `${hoverItemMarker}${label}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createItem(request: APIRequestContext, name: string): Promise<{ id: number; name: string }> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const body = await res.json();
  expect(body.name).toBe(name);
  return body;
}

export async function listItemNames(request: APIRequestContext): Promise<string[]> {
  const res = await request.get(`${appUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()).map((item: { name: string }) => item.name);
}

export class ItemsPage {
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  async goto(): Promise<void> {
    const loaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.goto(`${appUrl}/items`);
    await loaded;
  }

  item(name: string): Locator {
    return this.list.getByText(name, { exact: true });
  }

  async addItem(name: string): Promise<void> {
    await this.newItemInput.fill(name);
    await this.addItemButton.click();
  }

  /** text and title of every rendered list item, in order */
  async renderedItems(): Promise<{ text: string; title: string | null; children: number }[]> {
    return this.items.evaluateAll((lis) =>
      lis.map((li) => ({ text: li.textContent ?? "", title: li.getAttribute("title"), children: li.children.length })),
    );
  }
}

