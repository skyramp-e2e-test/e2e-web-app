// Page object for /items.
import type { Locator, Page } from "@playwright/test";
import { baseUrl } from "../support/items-api";

export class ItemsPage {
  constructor(private readonly page: Page) {}

  readonly userStatus = () => this.page.getByTestId("user-status");
  readonly newItemInput = () => this.page.getByLabel("New item");
  readonly addItemButton = () => this.page.getByRole("button", { name: "Add item" });
  readonly itemError = () => this.page.getByTestId("item-error");
  readonly list = () => this.page.getByTestId("items-list");
  readonly rows = () => this.page.getByTestId("item");

  /** The list row whose text contains name. */
  row(name: string): Locator {
    return this.rows().filter({ hasText: name });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** [visible text, title] of every row, in the order the page shows them. */
  async rowTextsAndTitles(): Promise<Array<[string, string | null]>> {
    return this.rows().evaluateAll((lis) => lis.map((li) => [li.textContent ?? "", li.getAttribute("title")] as [string, string | null]));
  }
}
