import { test, expect } from "@playwright/test";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

test("the Items page shows the item count above the list", async ({ page, request }) => {
  const countResponse = await request.get(`${APP_URL}/api/items/count`);
  expect(countResponse.status()).toBe(200);
  const { count } = await countResponse.json();

  await page.goto(`${APP_URL}/items`);

  const list = page.getByTestId("items-list");
  // The list has loaded once it shows as many items as the count.
  await expect(list.getByTestId("item")).toHaveCount(count);

  // The count is shown somewhere outside the list...
  const shownCount = page
    .getByText(new RegExp(`(^|\\D)${count}(\\D|$)`))
    .and(page.locator(':not([data-testid="items-list"] *)'));
  await expect(shownCount).toBeVisible();

  // ...and above it.
  const countBox = await shownCount.boundingBox();
  const listBox = await list.boundingBox();
  expect(countBox && listBox && countBox.y + countBox.height <= listBox.y).toBe(true);
});
