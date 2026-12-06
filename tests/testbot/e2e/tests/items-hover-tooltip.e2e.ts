// Each item in the Items page list shows its full name as a hover tooltip (title).
// The app has no API to delete items, so the items these tests add stay; each name carries a
// "tb-hover-" run id so .skyramp/cleanup/delete-hover-items.sh can remove them afterwards.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage } from "../pages/items-page";
import { createItem, listItems, runId } from "../support/items-api";

test.describe("Items list hover tooltip", () => {
  test("saved items show their exact full name, a 200-character one uncut, as the row tooltip", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    const shortName = `Desk lamp ${id}`;
    const longName = (`Long item ${id} ` + "abcdefghij".repeat(30)).slice(0, 200);
    expect(longName).toHaveLength(200);
    await createItem(request, shortName);
    await createItem(request, longName);
    const stored = await listItems(request);
    const storedShort = stored.find((i) => i.name === shortName)?.name;
    const storedLong = stored.find((i) => i.name === longName)?.name;
    expect(storedShort).toBe(shortName);
    expect(storedLong).toBe(longName);

    const items = new ItemsPage(page);
    await items.goto();

    for (const name of [shortName, longName]) {
      await test.step(`row for a ${name.length}-character name`, async () => {
        const row = items.rowTitled(name);
        await expect(row).toHaveCount(1);
        await row.hover();
        await expect(row).toHaveAttribute("title", name);
        await expect(row).toHaveText(name, { useInnerText: false });
        expect(await row.evaluate((el) => el.textContent)).toBe(name);
      });
    }

    const longTitle = await items.rowTitled(longName).getAttribute("title");
    expect(longTitle).toHaveLength(200);
    expect(longTitle).not.toContain("…");
  });

  test("an item added through the Add item form gets its trimmed name as tooltip without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    const typed = `  Spaced name ${id}  `;
    const trimmed = `Spaced name ${id}`;

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.list).toBeVisible();
    await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

    const response = await items.add(typed);
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(trimmed);

    const row = items.rowTitled(trimmed);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", trimmed);
    await expect(row).toHaveText(trimmed, { useInnerText: false });
    expect(await row.evaluate((el) => el.textContent)).toBe(trimmed);
    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  });

  test("a name with HTML-like and special characters appears verbatim in the tooltip", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    const name = `<b>Tom & "Jerry's"</b> café ✓ ${id}`;
    const created = await createItem(request, name);
    expect(created.name).toBe(name);

    const items = new ItemsPage(page);
    await items.goto();

    const row = items.rowTitled(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    expect(await row.evaluate((el) => el.getAttribute("title"))).toBe(name);
    expect(await row.evaluate((el) => el.textContent)).toBe(name);
    expect(await row.evaluate((el) => el.childElementCount)).toBe(0);
  });
});
