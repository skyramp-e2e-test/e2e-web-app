// Page object for /items, shared by the Items page tests.
import type { Locator, Page, Response } from "@playwright/test";

export type Item = { id: number; name: string; created_at: string };

/** The app's address, from SKYRAMP_TEST_BASE_URL; there is no default, so the tests never hit the wrong app. */
export function appUrl(): string {
  const url = process.env.SKYRAMP_TEST_BASE_URL;
  if (!url) throw new Error("SKYRAMP_TEST_BASE_URL is not set: point it at the running app");
  return url.replace(/\/$/, "");
}

/** A value read from the environment by name, failing with that name when it is unset. */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** How the page should word a count of items. */
export function formatCount(n: number): string {
  return n === 1 ? "1 item" : `${n} items`;
}

/** An item name no other run uses. */
export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const isItemsGet = (r: Response) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET";
const isItemsPost = (r: Response) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST";

export class ItemsPage {
  readonly count: Locator;
  readonly userStatus: Locator;
  readonly items: Locator;
  readonly nameInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.count = page.getByTestId("item-count");
    this.userStatus = page.getByTestId("user-status");
    this.items = page.getByTestId("item");
    this.nameInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
  }

  /** Resolves with the next GET /api/items response the page receives. */
  nextItemsLoad(): Promise<Response> {
    return this.page.waitForResponse(isItemsGet);
  }

  /** Opens /items and returns the items the page loaded. */
  async open(): Promise<Item[]> {
    const loaded = this.nextItemsLoad();
    await this.page.goto(`${appUrl()}/items`);
    return (await (await loaded).json()) as Item[];
  }

  /** Reloads /items and returns the items the page loaded. */
  async reload(): Promise<Item[]> {
    const loaded = this.nextItemsLoad();
    await this.page.reload();
    return (await (await loaded).json()) as Item[];
  }

  /** Submits the add-item form; returns the POST response and the items the page reloads after a success. */
  async add(name: string): Promise<{ post: Response; reloaded: Promise<Response> }> {
    await this.nameInput.fill(name);
    const posted = this.page.waitForResponse(isItemsPost);
    const reloaded = this.nextItemsLoad();
    reloaded.catch(() => undefined);
    await this.addButton.click();
    return { post: await posted, reloaded };
  }
}
