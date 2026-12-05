// The Items page shows how many items there are, above the list.
import { test, expect } from "@playwright/test";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

test("Items page shows the item count above the list", async ({ page }) => {
  const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
  await page.goto(`${APP_URL}/items`);
  const items: unknown[] = await (await listLoaded).json();

  const list = page.getByTestId("items-list");
  await expect(list.getByTestId("item")).toHaveCount(items.length);
  const shown = items.length;

  // Text that holds the count and no other number.
  const countText = page.getByText(new RegExp(`^\\D*(?<!\\d)${shown}(?!\\d)\\D*$`)).filter({ visible: true });
  await expect.poll(() => countText.count(), { message: `an element showing the count ${shown}` }).toBeGreaterThan(0);

  // Every element showing it sits above the list.
  const listTop = (await list.boundingBox())?.y ?? 0;
  const tops = await countText.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top + window.scrollY));
  expect(tops.every((top) => top < listTop)).toBe(true);
});
