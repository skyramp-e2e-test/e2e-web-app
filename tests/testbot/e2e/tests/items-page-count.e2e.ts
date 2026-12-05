import { test, expect } from "@playwright/test";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

test("items page shows the item count above the list", async ({ page, request }) => {
  await page.goto(`${APP_URL}/items`);
  const list = page.getByTestId("items-list");

  // Retried as a whole: another test may add an item between reading the count and the page.
  await expect(async () => {
    const countResponse = await request.get(`${APP_URL}/api/items/count`);
    expect(countResponse.status()).toBe(200);
    const { count } = await countResponse.json();
    await page.reload();
    await expect(list.getByTestId("item")).toHaveCount(count, { timeout: 2000 });

    // The count is shown as a number next to a word naming it (e.g. "3 items", "Items: 3", "Count: 3").
    const countText = new RegExp(`(item|count|total)\\D*(^|\\D)${count}(\\D|$)|(^|\\D)${count}\\s*items?\\b`, "i");
    const shownCount = page.getByText(countText).and(page.locator(":not([data-testid=item])"));
    await expect(shownCount).toBeVisible({ timeout: 2000 });

    const countBox = await shownCount.boundingBox();
    const listBox = await list.boundingBox();
    expect(countBox && listBox && countBox.y < listBox.y, "count is shown above the list").toBe(true);
  }).toPass({ timeout: 10000 });
});
