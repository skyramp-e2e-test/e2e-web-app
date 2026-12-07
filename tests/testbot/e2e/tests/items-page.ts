// Page objects for the e2e-web-app login and Items pages, shared by the Items tests.
import { expect, type APIRequestContext, type Locator, type Page, type Response } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

export type ApiItem = { id: number; name: string; created_at: string };

/** A name no other run or test uses, so a test finds its own item by the value it sent. */
export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Wraps the Playwright page with the Skyramp page. */
export function skyrampPage(page: Page): Page {
  return newSkyrampPlaywrightPage(page) as Page;
}

/** The test user's sign-in, read from the environment the run (or CI) supplies. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  return { email, password };
}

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
    await this.page.goto("/login");
  }

  async signInAs(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
  }
}

export class ItemsPage {
  readonly userStatus: Locator;
  readonly newItem: Locator;
  readonly addItem: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.newItem = page.getByLabel("New item");
    this.addItem = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto("/items");
  }

  /** The list row whose visible text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Fills New item, clicks Add item, and returns the POST /api/items response. */
  async add(name: string): Promise<Response> {
    await this.newItem.fill(name);
    const posted = this.page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    await this.addItem.click();
    return posted;
  }

  /** [title, textContent] of every row, in page order. */
  async rows(): Promise<Array<{ title: string | null; text: string | null }>> {
    return this.items.evaluateAll((lis) =>
      lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })),
    );
  }
}

export async function apiItems(request: APIRequestContext): Promise<ApiItem[]> {
  const res = await request.get("/api/items");
  expect(res.status()).toBe(200);
  return (await res.json()) as ApiItem[];
}

export async function apiCreateItem(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post("/api/items", { data: { name } });
  expect(res.status()).toBe(201);
  return (await res.json()) as ApiItem;
}

/**
 * Reloads /items until `check` holds for the rows it shows and GET /api/items read in the same attempt (other
 * tests may add items in between).
 */
async function expectRowsAgainstApi(
  items: ItemsPage,
  request: APIRequestContext,
  check: (rows: Array<{ title: string | null; text: string | null }>, names: string[]) => void,
): Promise<void> {
  await expect(async () => {
    await items.goto();
    const api = await apiItems(request);
    await expect(items.items).toHaveCount(api.length, { timeout: 3000 });
    check(await items.rows(), api.map((i) => i.name));
  }).toPass({ timeout: 30000 });
}

/** One row per saved item, each showing its name as text, in GET /api/items id order. */
export async function expectRowTextsMatchApi(items: ItemsPage, request: APIRequestContext): Promise<void> {
  await expectRowsAgainstApi(items, request, (rows, names) => {
    expect(rows.map((r) => r.text)).toEqual(names);
  });
}

/** Every row's text and hover title are its own name, in GET /api/items id order. */
export async function expectRowTitlesMatchApi(items: ItemsPage, request: APIRequestContext): Promise<void> {
  await expectRowsAgainstApi(items, request, (rows, names) => {
    expect(rows.map((r) => r.text)).toEqual(names);
    expect(rows.map((r) => r.title)).toEqual(names);
    expect(rows.map((r) => r.title)).toEqual(rows.map((r) => r.text));
  });
}
