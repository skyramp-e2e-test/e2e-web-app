// Items page: each listed item carries its full name as a hover tooltip (title attribute).
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, uniqueName } from "../support/items-page";

test.describe("Items page item tooltips", () => {
  test("every listed item has a tooltip and text equal to its name from the API", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const alpha = uniqueName("alpha");
    const beta = uniqueName("beta");
    await createItem(request, alpha);
    await createItem(request, beta);

    await items.goto();
    for (const name of [alpha, beta]) {
      const li = items.item(name);
      await expect(li).toHaveCount(1);
      await li.hover();
      await expect(li).toHaveAttribute("title", name);
      await expect(li).toHaveText(name);
    }

    // Each li, in order, has text and title equal to the API's name at the same position. Other tests may add
    // items meanwhile, so the page and the API are read again until one consistent snapshot agrees.
    await expect(async () => {
      await items.goto();
      await expect(items.item(beta)).toHaveCount(1);
      const shown = await items.textAndTitles();
      const names = (await listItems(request)).map((i) => i.name);
      expect(shown).toEqual(names.map((n) => [n, n]));
    }).toPass({ timeout: 20_000 });
  });

  test("a 300-character name is shown in full in the tooltip", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const prefix = `${uniqueName("long")}-`;
    const name = prefix + "x".repeat(300 - prefix.length);
    expect(name).toHaveLength(300);
    await createItem(request, name);

    await items.goto();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    expect(await li.getAttribute("title")).toHaveLength(300);
  });

  test("an item added through the form gets its full-name tooltip without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = uniqueName("form");

    await items.goto();
    await expect(items.userStatus).not.toBeEmpty();
    // Marks the document; a reload or navigation would drop it.
    await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));
    await items.newItemInput.fill(`  ${name}  `);
    const postPromise = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/items"));
    await items.addItemButton.click();
    checkRequestPayload((await postPromise).postDataJSON(), { name: `  ${name}  ` });

    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    // The new item is the last entry of the list: its [text, title] is the last pair.
    await expect.poll(async () => (await items.textAndTitles()).at(-1)).toEqual([name, name]);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  });

  test("a name with HTML-special characters and quotes appears literally in the tooltip", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `<b>Tom & "Jerry"</b> 'x' ${uniqueName("html")}`;
    await createItem(request, name);

    await items.goto();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    await expect(li).toHaveText(name);
    await expect(li.locator("*")).toHaveCount(0);
    await expect.poll(() => items.list.evaluate((ul) => ul.getElementsByTagName("b").length)).toBe(0);
  });

  test("an item added through the form keeps its full-name tooltip after a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = uniqueName("reload");

    await items.goto();
    await items.newItemInput.fill(name);
    const postPromise = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/items"));
    await items.addItemButton.click();
    checkRequestPayload((await postPromise).postDataJSON(), { name });
    await expect(items.item(name)).toHaveCount(1);

    await page.reload();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect(li).toHaveText(name);
    await expect(li).toHaveAttribute("title", name);
  });
});
