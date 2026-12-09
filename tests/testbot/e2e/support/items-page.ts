// Page objects for the login and Items pages, shared by the item-count browser tests.
import type { Page, Response } from "@playwright/test";
import { expect } from "@skyramp/skyramp";

export type Item = { id: number; name: string; created_at: string };

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

/** Address of a page of the app, from SKYRAMP_TEST_SERVICE_URL_UI. */
export function uiUrl(path: string): string {
  return new URL(path, requiredEnv("SKYRAMP_TEST_SERVICE_URL_UI")).toString();
}

/** The sign-in the app seeds, read from the run's login variables. */
export function uiLogin(): { email: string; password: string } {
  return { email: requiredEnv("SKYRAMP_UI_USERNAME"), password: requiredEnv("SKYRAMP_UI_PASSWORD") };
}

/** The text the Items page should show for n items. */
export function countText(n: number): string {
  return n === 1 ? "1 item" : `${n} items`;
}

/** A name no other run has used; the cleanup script removes items named this way. */
export function uniqueItemName(): string {
  return `count-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isItemsGet(res: Response): boolean {
  return res.request().method() === "GET" && new URL(res.url()).pathname === "/api/items";
}

function isItemsPost(res: Response): boolean {
  return res.request().method() === "POST" && new URL(res.url()).pathname === "/api/items";
}

export class LoginPage {
  constructor(private readonly page: Page) {}

  readonly email = () => this.page.getByLabel("Email");
  readonly password = () => this.page.getByLabel("Password");
  readonly signIn = () => this.page.getByRole("button", { name: "Sign in" });

  async goto(): Promise<void> {
    await this.page.goto(uiUrl("/login"));
  }

  async signInAs(email: string, password: string): Promise<void> {
    await this.email().fill(email);
    await this.password().fill(password);
    await this.signIn().click();
    await this.page.waitForURL(/\/items$/);
  }
}

export class ItemsPage {
  constructor(private readonly page: Page) {}

  readonly count = () => this.page.getByTestId("item-count");
  readonly userStatus = () => this.page.getByTestId("user-status");
  readonly items = () => this.page.getByTestId("item");
  readonly list = () => this.page.getByTestId("items-list");
  readonly nameInput = () => this.page.getByLabel("New item");
  readonly addButton = () => this.page.getByRole("button", { name: "Add item" });
  readonly error = () => this.page.getByTestId("item-error");
  readonly item = (name: string) => this.list().getByTestId("item").filter({ hasText: name });

  /** Resolves with the next GET /api/items the page makes, and its body. */
  nextItemsLoad(): Promise<Item[]> {
    return this.page.waitForResponse(isItemsGet).then((res) => res.json());
  }

  /** Opens /items and returns the items the page's own GET /api/items received. */
  async open(): Promise<Item[]> {
    const loaded = this.nextItemsLoad();
    await this.page.goto(uiUrl("/items"));
    return loaded;
  }

  /** Reloads /items and returns the items the page's own GET /api/items received. */
  async reload(): Promise<Item[]> {
    const loaded = this.nextItemsLoad();
    await this.page.reload();
    return loaded;
  }

  /** Submits a name through the form; returns the POST response and the request body the page sent. */
  async submit(name: string): Promise<{ status: number; sent: unknown }> {
    await this.nameInput().fill(name);
    const posted = this.page.waitForResponse(isItemsPost);
    await this.addButton().click();
    const res = await posted;
    return { status: res.status(), sent: res.request().postDataJSON() };
  }

  /** Waits until the list shows exactly these names, in this order. */
  async expectListed(items: Item[]): Promise<void> {
    await expect(this.items()).toHaveText(items.map((i) => i.name));
  }
}
