// Page object for the sign-in and /items pages, shared by the items hover tests.
import { expect, type APIRequestContext, type Locator, type Page, type Response } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type ApiItem = { id: number; name: string; created_at: string };

/** A marker unique to this run; every item a hover test creates carries it, so its cleanup can find it. */
export function uniqueTag(): string {
  return `tbhover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function credentials(): { username: string; password: string } {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { username, password };
}

export async function createItemViaApi(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post(`${appUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as ApiItem;
  expect(item.name).toBe(name);
  return item;
}

export async function listItemsViaApi(request: APIRequestContext): Promise<ApiItem[]> {
  const res = await request.get(`${appUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as ApiItem[];
}

export class ItemsPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;
  readonly userStatus: Locator;
  readonly list: Locator;
  readonly items: Locator;
  readonly newItemInput: Locator;
  readonly addItem: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByLabel("Email");
    this.password = page.getByLabel("Password");
    this.signIn = page.getByTestId("login-submit");
    this.userStatus = page.getByTestId("user-status");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
    this.newItemInput = page.getByLabel("New item");
    this.addItem = page.getByTestId("add-item-submit");
    this.error = page.getByTestId("item-error");
  }

  /** The list entry whose hover title is exactly `name`. */
  itemTitled(name: string): Locator {
    return this.list.getByTitle(name, { exact: true });
  }

  /** Waits for the GET /api/items the page itself makes, and returns the items it was given. */
  waitForItemsLoad(): Promise<Response> {
    return this.page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
  }

  /** Signs in through /login and lands on /items; returns the items the list was loaded with. */
  async signInFromLogin(): Promise<ApiItem[]> {
    const { username, password } = credentials();
    await this.page.goto(`${appUrl}/login`);
    await this.email.fill(username);
    await this.password.fill(password);
    const loaded = this.waitForItemsLoad();
    await this.signIn.click();
    await expect(this.page).toHaveURL(/\/items$/);
    await expect(this.userStatus).toHaveText(`Signed in as ${username}`);
    return (await (await loaded).json()) as ApiItem[];
  }

  /** Reloads /items and returns the items the list was loaded with. */
  async reload(): Promise<ApiItem[]> {
    const loaded = this.waitForItemsLoad();
    await this.page.reload();
    return (await (await loaded).json()) as ApiItem[];
  }

  /** Each list entry's hover title and visible text, in list order. */
  async entries(): Promise<{ title: string | null; text: string | null }[]> {
    return this.items.evaluateAll((lis) =>
      lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })),
    );
  }

  /** Asserts the list shows exactly `loaded`, in order: one entry per item, text and title its name. */
  async expectListMatches(loaded: ApiItem[]): Promise<void> {
    await expect(this.items).toHaveCount(loaded.length);
    expect(await this.entries()).toEqual(loaded.map((i) => ({ title: i.name, text: i.name })));
  }

  /** Asserts the list ends with an entry whose title and text are both `name` (order is what this checks). */
  async expectLastEntry(name: string): Promise<void> {
    await expect.poll(async () => (await this.entries()).at(-1)).toEqual({ title: name, text: name });
  }

  /** Asserts no list entry holds child elements, so no name's markup was rendered as HTML. */
  async expectNoMarkupRendered(): Promise<void> {
    expect(await this.items.evaluateAll((lis) => lis.filter((li) => li.childElementCount > 0).length)).toBe(0);
  }

  /** Hovers the entry titled `name` and asserts it still shows `name` as its title and text, with no child elements. */
  async hoverAndExpectFullName(name: string): Promise<void> {
    const entry = this.itemTitled(name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    await expect(entry).toHaveText(name, { useInnerText: false });
    expect(await entry.evaluate((li) => li.textContent)).toBe(name);
    expect(await entry.evaluate((li) => li.childElementCount)).toBe(0);
  }
}
