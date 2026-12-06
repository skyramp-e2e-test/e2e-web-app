// Shared steps for the Items page (/items) and the login page that leads to it.
import { checkRequestPayload, expect } from "@skyramp/skyramp";
import type { Locator, Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

export type ApiItem = { id: number; name: string; created_at: string };

/** A name no other run or test uses, so a test finds its own item by the value it sent. */
export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Signs in through /login with the run's UI login and checks the Items page greets that user. */
export async function signIn(page: Page): Promise<string> {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${baseUrl}/items`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  return email;
}

/** The list item whose text is exactly `name`. */
export function itemNamed(page: Page, name: string): Locator {
  return page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
}

/**
 * Types `typed` into New item, clicks Add item, checks the request body carries it as sent, and waits for the
 * list item showing `shown` (the name the server stores).
 */
export async function addItemThroughForm(page: Page, typed: string, shown: string = typed): Promise<Locator> {
  await page.getByLabel("New item").fill(typed);
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Add item" }).click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  expect(response.status()).toBe(201);
  const item = itemNamed(page, shown);
  await expect(item).toHaveCount(1);
  await expect(item).toHaveText(shown);
  return item;
}

/** The item names GET /api/items returns, in its order. */
export async function apiItemNames(page: Page): Promise<string[]> {
  const res = await page.request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return ((await res.json()) as ApiItem[]).map((i) => i.name);
}

/** Text and title of every list item, in page order. */
export async function listedItems(page: Page): Promise<{ text: string; title: string | null }[]> {
  return page
    .getByTestId("items-list")
    .getByTestId("item")
    .evaluateAll((els) => els.map((el) => ({ text: el.textContent ?? "", title: el.getAttribute("title") })));
}
