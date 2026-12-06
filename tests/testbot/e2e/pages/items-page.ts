import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export type ApiItem = { id: number; name: string; created_at: string };

/** A tag that makes this run's item names unique, so a test finds the items it made (and cleanup finds them too). */
export function uniqueTag(): string {
  return `tbhover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The sign-in credentials the run supplies; never written into the test. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  return { email, password };
}

/** Creates an item through POST /api/items and returns the stored item. */
export async function createItemViaApi(request: APIRequestContext, name: string): Promise<ApiItem> {
  const res = await request.post("/api/items", { data: { name } });
  expect(res.status(), `POST /api/items ${JSON.stringify(name)}`).toBe(201);
  return (await res.json()) as ApiItem;
}

/** GET /api/items: every item, in id order. */
export async function listItemsViaApi(request: APIRequestContext): Promise<ApiItem[]> {
  const res = await request.get("/api/items");
  expect(res.status()).toBe(200);
  return (await res.json()) as ApiItem[];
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
  readonly newItemInput: Locator;
  readonly addItemButton: Locator;
  readonly error: Locator;
  readonly list: Locator;
  readonly items: Locator;

  constructor(readonly page: Page) {
    this.userStatus = page.getByTestId("user-status");
    this.newItemInput = page.getByLabel("New item");
    this.addItemButton = page.getByRole("button", { name: "Add item" });
    this.error = page.getByTestId("item-error");
    this.list = page.getByTestId("items-list");
    this.items = this.list.getByTestId("item");
  }

  async goto(): Promise<void> {
    await this.page.goto("/items");
  }

  /** The listed item whose whole text is exactly `name`. */
  item(name: string): Locator {
    return this.items.filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  }

  /** Signs in through /login, which lands on /items. */
  async signIn(): Promise<void> {
    const { email, password } = credentials();
    const login = new LoginPage(this.page);
    await login.goto();
    await login.signInAs(email, password);
    await expect(this.page).toHaveURL(/\/items$/);
    await expect(this.userStatus).toHaveText(`Signed in as ${email}`);
  }

  /** Types a name in New item and clicks Add item; returns the POST /api/items response. */
  async addItem(name: string) {
    await this.newItemInput.fill(name);
    const response = this.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await this.addItemButton.click();
    return response;
  }

  /** Text, title, data-testid and child-element count of every li in the list, in page order. */
  async listedItems(): Promise<{ text: string | null; title: string; testid: string | undefined; children: number }[]> {
    return this.list.getByRole("listitem").evaluateAll((lis) =>
      lis.map((li) => ({
        text: li.textContent,
        title: (li as HTMLElement).title,
        testid: (li as HTMLElement).dataset.testid,
        children: li.childElementCount,
      })),
    );
  }
}
