// Shared by the items-page browser tests: the Items page object and the items API they seed and read through.
import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { getBaseUrl, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

export interface Item {
  id: number;
  name: string;
}

/** A suffix that keeps the names one run creates apart from every other run's. */
export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** A name exactly `length` characters long that starts with `prefix`. */
export function nameOfLength(prefix: string, length: number): string {
  return (prefix + " " + "x".repeat(length)).slice(0, length);
}

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  if (res.status() !== 201) throw new Error(`POST /api/items answered ${res.status()}: ${await res.text()}`);
  return (await res.json()) as Item;
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  if (res.status() !== 200) throw new Error(`GET /api/items answered ${res.status()}: ${await res.text()}`);
  return (await res.json()) as Item[];
}

export class ItemsPage {
  readonly page: Page;
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly rows: Locator;

  constructor(page: Page) {
    // Skyramp page wrapper: every action and check below goes through it.
    this.page = newSkyrampPlaywrightPage(page);
    this.userStatus = this.page.getByTestId("user-status");
    this.newItemInput = this.page.getByLabel("New item");
    this.addItemButton = this.page.getByRole("button", { name: "Add item" });
    this.error = this.page.getByTestId("item-error");
    this.list = this.page.getByTestId("items-list");
    this.rows = this.page.getByTestId("item");
  }

  /** Opens /items and returns the item list the page loaded from GET /api/items. */
  async open(): Promise<Item[]> {
    const loaded = this.page.waitForResponse(
      (r: Response) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
    await this.page.goto(`${baseUrl}/items`);
    return (await (await loaded).json()) as Item[];
  }

  /** The row whose whole visible text is `name`. */
  row(name: string): Locator {
    return this.list.getByText(name, { exact: true });
  }

  /** Fills New item, clicks Add item, and returns the POST /api/items it sent. */
  async add(typed: string): Promise<Response> {
    await this.newItemInput.fill(typed);
    const posted = this.page.waitForResponse(
      (r: Response) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    await this.addItemButton.click();
    return posted;
  }

  async rowTexts(): Promise<string[]> {
    return this.rows.evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  }

  /** How many child elements each row holds: 0 when its name is rendered as plain text, with no markup. */
  async rowElementCounts(): Promise<number[]> {
    return this.rows.evaluateAll((els) => els.map((el) => el.childElementCount));
  }

  async rowTitles(): Promise<string[]> {
    return this.rows.evaluateAll((els) => els.map((el) => el.getAttribute("title") ?? "<no title>"));
  }
}
