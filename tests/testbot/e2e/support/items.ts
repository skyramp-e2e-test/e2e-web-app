// Shared by the items page tests: the app's addresses, the items API and the /items page object.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

/** Reads an address from its variable; stops when it is unset, so the tests never hit a default address. */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: it names the address these tests run against`);
  return value.replace(/\/$/, "");
}

export const appUrl = () => requiredEnv("SKYRAMP_TEST_BASE_URL");
export const uiUrl = () => requiredEnv("SKYRAMP_TEST_SERVICE_URL_UI");

export type Item = { id: number; name: string; created_at: string };

/** A name unique to this run, so a test finds its own items among everyone else's. */
export const uniqueToken = (label: string) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${appUrl()}/api/items`, { data: { name } });
  expect(res.status(), `POST /api/items ${JSON.stringify(name)}`).toBe(201);
  return (await res.json()) as Item;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${appUrl()}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

/** The /items page. */
export class ItemsPage {
  readonly list: Locator;
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addButton: Locator;
  readonly error: Locator;
  readonly userStatus: Locator;

  constructor(readonly page: Page) {
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.userStatus = page.getByTestId("user-status");
  }

  async goto() {
    const loaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.goto(`${uiUrl()}/items`);
    await loaded;
  }

  /** The one entry whose whole text is `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });
  }

  /** Text and title of every entry, in the order shown. */
  async entries(): Promise<{ text: string; title: string | null }[]> {
    return this.items.evaluateAll((els) => els.map((el) => ({ text: el.textContent ?? "", title: el.getAttribute("title") })));
  }
}
