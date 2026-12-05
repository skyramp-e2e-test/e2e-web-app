// /items page: adding an item with an 80-character name (the limit) works from the add-item form.
// Recorded with the Skyramp walk helper; the walk stopped where the app refused the name.
import { test, expect } from "@playwright/test";
import { newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

test("adds an item with an 80-character name from the items page", async ({ page: playwrightPage }, testInfo) => {
  const page = newSkyrampPlaywrightPage(playwrightPage, testInfo);
  const name = `W80-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}-`.padEnd(80, "w");
  expect(name).toHaveLength(80);

  await page.goto(`${BASE_URL}/items`);
  const input = page.getByTestId("item-name-input");
  const itemsList = page.getByTestId("items-list");
  const errorMessage = page.getByTestId("item-error");
  await expect(input).toBeVisible();

  await input.fill(name);
  await expect(input).toHaveValue(name);

  const requestPromise = page.waitForRequest(
    (request: { url(): string; method(): string }) =>
      request.url().endsWith("/api/items") && request.method() === "POST"
  );
  await page.getByTestId("add-item-submit").click();
  const request = await requestPromise;
  expect(request.postDataJSON()).toEqual({ name });

  await expect(itemsList.getByTestId("item").filter({ hasText: name })).toHaveText([name]);
  await expect(errorMessage).toBeHidden();
  await expect(input).toHaveValue("");
});
