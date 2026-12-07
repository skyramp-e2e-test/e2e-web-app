import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

/** Where the app answers; the pages and the API are served by the same Express app. */
export const baseUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export interface StoredItem {
  id: number;
  name: string;
  created_at: string;
}

/** A suffix that makes names this run creates unique, so a test finds its own items. */
export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** POST /api/items as the plan's cases send it; returns the stored item. */
export async function createItem(request: APIRequestContext, name: string): Promise<StoredItem> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status(), `POST /api/items ${JSON.stringify(name)}`).toBe(201);
  return (await res.json()) as StoredItem;
}

/** GET /api/items: every item, in id order. */
export async function listItems(request: APIRequestContext): Promise<StoredItem[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as StoredItem[];
}

/** The Items page (/items, public/items.html). */
export class ItemsPage {
  readonly userStatus: Locator;
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly itemError: Locator;
  readonly itemsList: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.itemError = page.getByTestId("item-error");
    this.itemsList = page.getByTestId("items-list");
    this.items = this.itemsList.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/items`);
  }

  /** The list entry whose whole visible text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Types `name` into New item and submits; resolves with the POST /api/items request's JSON body. */
  async addItem(name: string): Promise<unknown> {
    await this.newItemInput.fill(name);
    const posted = this.page.waitForRequest(
      (req) => req.method() === "POST" && new URL(req.url()).pathname === "/api/items",
    );
    await this.addItemButton.click();
    return (await posted).postDataJSON();
  }
}

/** The Login page (/login, public/login.html). */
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

  async signInAs(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.signIn.click();
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
