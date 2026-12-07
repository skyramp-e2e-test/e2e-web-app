import type { Locator, Page, Response } from "@playwright/test";

/** The Items page (/items): the item list and the Add item form. */
export class ItemsPage {
  readonly userStatus: Locator;
  readonly items: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;

  constructor(private readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.items = page.getByTestId("item");
    this.nameInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
  }

  /** Opens /items and returns the item list the page loaded from GET /api/items. */
  async open(): Promise<Array<{ id: number; name: string }>> {
    const loaded = this.waitForList();
    await this.page.goto("/items");
    return (await loaded).json();
  }

  /** The list item whose whole text is exactly `name`. */
  item(name: string): Locator {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return this.items.filter({ hasText: new RegExp(`^\\s*${escaped}\\s*$`) });
  }

  /** The visible text of every listed item, in the order the list shows them. */
  async listedNames(): Promise<Array<string | null>> {
    return this.items.allTextContents();
  }

  /** Types `name` into New item, clicks Add item and returns the POST /api/items response. */
  async add(name: string): Promise<Response> {
    await this.nameInput.fill(name);
    const posted = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    const reloaded = this.waitForList();
    await this.addButton.click();
    const response = await posted;
    if (response.ok()) await reloaded;
    return response;
  }

  private waitForList(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
  }
}
