import { test, expect } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: it must give the address of the app under test`);
  return value;
}

const UI_URL = requireEnv("SKYRAMP_TEST_SERVICE_URL_UI");
const APP_URL = requireEnv("SKYRAMP_TEST_BASE_URL");

test("the Items page shows the item count above the list", async ({ page, request }) => {
  await page.goto(new URL("/items", UI_URL).toString());
  const list = page.getByTestId("items-list");
  await expect(list).toBeAttached();

  // The text of the page above the list must show the count GET /api/items/count gives,
  // next to the word "item(s)" or "count".
  await expect
    .poll(
      async () => {
        const response = await request.get(new URL("/api/items/count", APP_URL).toString());
        const { count } = await response.json();
        const above = await list.evaluate((el) => {
          const range = document.createRange();
          range.setStart(document.body, 0);
          range.setEndBefore(el);
          return range.toString().replace(/\s+/g, " ");
        });
        const shown = new RegExp(`(\\b${count}\\s+items?\\b)|(\\b(count|items?)\\s*[:=]?\\s*${count}\\b)`, "i");
        return shown.test(above) ? "count shown above the list" : `count ${count} not in: ${above.trim()}`;
      },
      { timeout: 10000 }
    )
    .toBe("count shown above the list");
});
