import { expect, getBaseUrl } from "@skyramp/skyramp";
import type { APIRequestContext, Locator, Page } from "@playwright/test";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

/** A suffix that makes the names a test creates unique to its run. */
export function runId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Creates an item through POST /api/items and returns the stored record. */
export async function createItem(request: APIRequestContext, name: string): Promise<{ id: number; name: string }> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return res.json();
}

/** The Items page (/items): the add-item form and the list of items. */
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
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The list item whose visible text is exactly `name`. */
  itemByText(name: string): Locator {
    return this.list.getByText(name, { exact: true });
  }

  /** The list item whose hover tooltip (title) is exactly `name`. */
  itemByTitle(name: string): Locator {
    return this.list.getByTitle(name, { exact: true });
  }

  async addItem(name: string): Promise<void> {
    await this.newItemInput.fill(name);
    await this.addItemButton.click();
  }

  /** Each listed item's title and text, in list order. */
  async titlesAndTexts(): Promise<{ title: string | null; text: string | null }[]> {
    return this.items.evaluateAll((lis) => lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })));
  }
}

/** The sign-in page (/login). */
export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.signIn = page.getByRole("button", { name: "Sign in" });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }

  async login(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
  }
}
