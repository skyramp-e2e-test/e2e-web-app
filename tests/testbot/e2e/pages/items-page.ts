import { expect, type Locator, type Page } from "@playwright/test";

/** /items: the signed-in status, the Add item form and the items list. */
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
    this.rows = this.list.getByTestId("item");
  }

  /** Opens /items and returns the items the page loaded from GET /api/items, as the server sent them. */
  async goto(baseUrl: string): Promise<{ id: number; name: string }[]> {
    const loaded = this.page.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET");
    await this.page.goto(`${baseUrl}/items`);
    return (await loaded).json();
  }

  /** The row whose visible text is exactly `name`. */
  row(name: string): Locator {
    return this.rows.and(this.page.getByText(name, { exact: true }));
  }

  /** Every row's title attribute and visible text, in list order. */
  async titlesAndTexts(): Promise<{ title: string | null; text: string | null }[]> {
    return this.rows.evaluateAll((lis) => lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })));
  }

  /** The last row's title and visible text: rows are in id order, so this is the newest item. */
  async lastTitleAndText(): Promise<{ title: string | null; text: string | null } | undefined> {
    return (await this.titlesAndTexts()).at(-1);
  }

  /** Number of bold elements inside the row with exactly this name (markup interpreted would make one). */
  async boldElementsIn(name: string): Promise<number> {
    return this.row(name).evaluate((li) => li.querySelectorAll("b").length);
  }

  async expectSignedInAs(email: string): Promise<void> {
    await expect(this.userStatus).toContainText(`Signed in as ${email}`);
  }
}
