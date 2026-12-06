import type { Locator, Page, Response } from "@playwright/test";

/** The /items page: the add-item form and the items list. */
export class ItemsPage {
  readonly userStatus: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly rows: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.rows = page.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto("/items");
  }

  /** The list row whose hover tooltip (title) is exactly `name`. */
  rowTitled(name: string): Locator {
    return this.list.getByTitle(name, { exact: true });
  }

  /** Types `name` into New item, clicks Add item and returns the POST /api/items response. */
  async add(name: string): Promise<Response> {
    await this.newItem.fill(name);
    const posted = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await this.addItem.click();
    return posted;
  }

  /** Each row's title attribute and text, in list order. */
  async rowTitlesAndTexts(): Promise<{ title: string; text: string }[]> {
    return this.rows.evaluateAll((els) =>
      els.map((el) => ({ title: el.getAttribute("title") ?? "", text: el.textContent ?? "" })),
    );
  }
}
