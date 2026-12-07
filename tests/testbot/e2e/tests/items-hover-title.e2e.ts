// Items page: each listed item shows its full name as its hover text (the li's title attribute).
// The native tooltip is not in the DOM, so the title attribute is what is asserted.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItemViaApi, listItemsViaApi, uniqueTag } from "../pages/items-page";

test.describe("Items page hover title", () => {
  test("every item listed when the page loads has its own full name as its hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag("hover-existing");
    const names = [`Alpha ${tag}`, `Bravo ${tag}`, `Charlie ${tag}`];
    for (const name of names) await createItemViaApi(request, name);
    const stored = (await listItemsViaApi(request)).filter((i) => i.name.endsWith(tag)).map((i) => i.name);
    expect(stored).toEqual(names);

    const items = new ItemsPage(page);
    await items.goto();

    for (const name of names) {
      const li = items.itemWithTitle(name);
      await expect(li).toHaveCount(1);
      await expect(li).toHaveText(name);
      await expect(li).toHaveAttribute("title", name);
    }
    await items.itemWithTitle(names[0]).hover();

    const all = await items.titlesAndTexts();
    expect(all.length).toBeGreaterThanOrEqual(names.length);
    for (const { title, text } of all) expect(title).toBe(text);
  });

  test("a name of more than 300 characters added through the form is the whole hover title", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag("hover-long-form");
    const longName = `${"Long item name segment ".repeat(14)}${tag}`;
    expect(longName.length).toBeGreaterThan(300);

    const items = new ItemsPage(page);
    await items.goto();
    const response = await items.addItem(longName);
    checkRequestPayload(response.request().postDataJSON(), { name: longName });
    expect(response.status()).toBe(201);

    const li = items.itemWithTitle(longName);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveText(longName);
    const title = await li.getAttribute("title");
    expect(title?.length).toBe(longName.length);
    expect(title).toBe(longName);
  });

  test("a 5000 character name created through the API is the whole hover title after a reload", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag("hover-long-api");
    const longName = `${"x".repeat(5000 - tag.length - 1)} ${tag}`;
    expect(longName.length).toBe(5000);
    const created = await createItemViaApi(request, longName);
    expect(created.name).toBe(longName);

    const items = new ItemsPage(page);
    await items.goto();
    const reloaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await page.reload();
    await reloaded;

    const li = items.itemWithTitle(longName);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveText(longName);
    const title = await li.getAttribute("title");
    expect(title?.length).toBe(5000);
    expect(title).toBe(longName);
  });

  test("an item just added through the form shows its trimmed full name as hover title without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag("hover-padded");
    const typed = `   Padded ${tag}   `;
    const stored = `Padded ${tag}`;

    const items = new ItemsPage(page);
    await items.goto();
    let reloaded = false;
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) reloaded = true;
    });

    const response = await items.addItem(typed);
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(stored);

    const li = items.itemWithTitle(stored);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveText(stored);
    await expect(li).toHaveAttribute("title", stored);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
    expect(reloaded).toBe(false);
  });

  test("names with quotes, ampersands, angle brackets and non-ASCII characters are the literal hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag("hover-special");
    const names = [`Quote "a" & <b>tag</b> 'x' ${tag}`, `Ünïcødé ✓ 日本語 ${tag}`];
    for (const name of names) expect((await createItemViaApi(request, name)).name).toBe(name);

    const items = new ItemsPage(page);
    await items.goto();

    for (const name of names) {
      const li = items.itemWithTitle(name);
      await expect(li).toHaveCount(1);
      await expect(li).toHaveText(name);
      expect(await li.getAttribute("title")).toBe(name);
      expect(await li.evaluate((el) => el.children.length)).toBe(0);
    }
  });
});
