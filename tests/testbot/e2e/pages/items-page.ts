// Page object for /items, the Items page (public/items.html).
import { expect, type Locator, type Page, type APIRequestContext } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

/** A suffix that keeps the names one run creates apart from those of earlier runs. */
export const runTag = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Creates an item through POST /api/items and returns the stored record. */
export async function createItem(request: APIRequestContext, name: string): Promise<{ id: number; name: string }> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return res.json();
}

export class ItemsPage {
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.items = page.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  /** Opens /items and returns the items its GET /api/items answered with, in that order. */
  async goto(): Promise<{ id: number; name: string }[]> {
    const loaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.goto(`${appUrl}/items`);
    return (await loaded).json();
  }

  /** The list items whose visible text is exactly `name` (surrounding whitespace not ignored). */
  itemsNamed(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** The list items whose title (hover text) is exactly `name`. */
  itemsTitled(name: string): Locator {
    return this.items.and(this.page.getByTitle(name, { exact: true }));
  }

  /** Fills New item, clicks Add item and returns the POST /api/items request body and response status. */
  async add(name: string): Promise<{ body: unknown; status: number }> {
    await this.newItemInput.fill(name);
    const posted = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await this.addItemButton.click();
    const res = await posted;
    return { body: res.request().postDataJSON(), status: res.status() };
  }

  /** Hovers `item` and checks its title (the hover text) and its text are both exactly `name`. */
  async expectHoverShowsName(item: Locator, name: string): Promise<void> {
    await item.hover();
    await expect(item).toHaveAttribute("title", name);
    await expect.poll(() => item.textContent()).toBe(name);
  }
}
