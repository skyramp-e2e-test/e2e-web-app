// Page object for /items and the API calls its tests use to arrange data.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

/** The app's address, read only from its variable: a default would quietly test the wrong place. */
export function appBaseUrl(): string {
  const url = process.env.SKYRAMP_TEST_BASE_URL;
  if (!url) throw new Error("SKYRAMP_TEST_BASE_URL is not set: it must be the address of the app under test");
  return url.replace(/\/$/, "");
}

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** A suffix that makes the names one run creates unique to it. */
export function runId(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Creates an item the way older data was saved: POST /api/items with a plain {name}. */
export async function createItemThroughApi(request: APIRequestContext, name: string): Promise<{ id: number; name: string }> {
  const res = await request.post(`${appBaseUrl()}/api/items`, { data: { name } });
  expect(res.status(), `POST /api/items for ${JSON.stringify(name)}`).toBe(201);
  const body = await res.json();
  expect(body.name).toBe(name);
  return body;
}

export async function listItemsThroughApi(request: APIRequestContext): Promise<Array<{ id: number; name: string }>> {
  const res = await request.get(`${appBaseUrl()}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

export class ItemsPage {
  readonly page: Page;
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly items: Locator;

  constructor(page: Page) {
    this.page = newSkyrampPlaywrightPage(page);
    this.userStatus = this.page.getByTestId("user-status");
    this.newItemInput = this.page.getByLabel("New item");
    this.addItemButton = this.page.getByRole("button", { name: "Add item" });
    this.itemError = this.page.getByTestId("item-error");
    this.items = this.page.getByTestId("items-list").getByTestId("item");
  }

  async goto(): Promise<void> {
    const loaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.page.goto(`${appBaseUrl()}/items`);
    await loaded;
  }

  /** The list item whose whole text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Fills New item, clicks Add item and waits for the POST and the list reload; returns the POST's request body. */
  async addItem(name: string): Promise<unknown> {
    await this.newItemInput.fill(name);
    const posted = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    const reloaded = this.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await this.addItemButton.click();
    const response = await posted;
    await reloaded;
    return response.request().postDataJSON();
  }

  /** Every listed item's visible text and title, read together. */
  async textsAndTitles(): Promise<Array<{ text: string; title: string | null }>> {
    return this.items.evaluateAll((lis) => lis.map((li) => ({ text: li.textContent ?? "", title: li.getAttribute("title") })));
  }

  /** The visible text of the item listed last; the list is ordered by creation, so order is what this reads. */
  async lastItemText(): Promise<string | undefined> {
    const listed = await this.textsAndTitles();
    return listed[listed.length - 1]?.text;
  }

  /** How many child elements an item has: 0 when its name is plain text, not parsed as HTML. */
  async childElementCount(item: Locator): Promise<number> {
    return item.evaluate((li) => li.childElementCount);
  }
}

export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${appBaseUrl()}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
