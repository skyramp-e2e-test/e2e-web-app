// Locators and helpers for the /items view, shared by the browser tests in this folder.
import type { Page } from "@playwright/test";

export const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";
export const pageTimeout = 15000;

export function itemsView(page: Page) {
  return {
    heading: page.getByRole("heading", { level: 1 }),
    userStatus: page.getByTestId("user-status"),
    newItem: page.getByLabel("New item"),
    addItem: page.getByRole("button", { name: "Add item" }),
    error: page.getByTestId("item-error"),
    empty: page.getByTestId("items-empty"),
    list: page.getByTestId("items-list"),
    items: page.getByTestId("item"),
    itemNamed: (name: string) => page.getByTestId("item").filter({ hasText: new RegExp(`^${name}$`) }),
  };
}

export function itemsLoaded(page: Page) {
  return page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
}
