// Items page: each item in the list shows its full name on hover (the list item's title attribute).
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page } from "@playwright/test";
import { baseUrl, createItem, listItems, uniqueName } from "../items-api";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

/** The list item whose visible text is exactly `name`. */
function itemNamed(page: Page, name: string) {
  return page.getByTestId("item").and(page.getByText(name, { exact: true }));
}

/** A name of exactly `length` characters: letters and single spaces, no leading or trailing space. */
function longName(length: number): string {
  let name = uniqueName("Long hover").replace(/[^A-Za-z ]/g, "x");
  const words = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel"];
  for (let i = 0; name.length < length + 10; i++) name += ` ${words[i % words.length]}`;
  name = name.slice(0, length);
  return name.endsWith(" ") ? `${name.slice(0, -1)}z` : name;
}

test.describe("Items page shows each item's full name on hover", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
  });

  test("an item already stored when the page opens shows its exact name on hover", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("Hover item");
    const stored = await createItem(name);
    expect(stored.name).toBe(name);

    await page.goto(`${baseUrl}/items`);
    const item = itemNamed(page, name);
    await expect(item).toHaveCount(1);
    await item.hover();
    await expect(item).toHaveAttribute("title", stored.name);
    await expect(item).toHaveText(stored.name, { useInnerText: true });
  });

  test("a 300-character name is shown in full on hover", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = longName(300);
    expect(name).toHaveLength(300);
    const stored = await createItem(name);
    expect(stored.name).toBe(name);

    await page.goto(`${baseUrl}/items`);
    const item = itemNamed(page, name);
    await expect(item).toHaveCount(1);
    await item.hover();
    await expect(item).toHaveAttribute("title", name);
    expect(await item.getAttribute("title")).toHaveLength(300);
  });

  test("an item just added through the Add item form shows its trimmed name on hover without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("Added hover");
    const typed = `  ${name}  `;

    await page.goto(`${baseUrl}/items`);
    await expect(page.getByTestId("items-list")).toBeVisible();
    const navigations: string[] = [];
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navigations.push(frame.url());
    });

    await page.getByLabel("New item").fill(typed);
    const postPromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    const reloadPromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.getByRole("button", { name: "Add item" }).click();
    const post = await postPromise;
    checkRequestPayload(post.request().postDataJSON(), { name: typed });
    expect(post.status()).toBe(201);
    await reloadPromise;

    // The order is what is checked here: the new item is the last entry.
    const item = itemNamed(page, name);
    await expect(item).toHaveText(name, { useInnerText: true });
    await expect.poll(() => page.getByTestId("item").evaluateAll((els) => els.map((el) => el.textContent).pop())).toBe(name);
    await item.hover();
    await expect(item).toHaveAttribute("title", name);
    await expect.poll(() => page.getByTestId("item").evaluateAll((els) => els.map((el) => el.getAttribute("title")).pop())).toBe(name);
    await expect(page.getByLabel("New item")).toHaveValue("");
    await expect(page.getByTestId("item-error")).toBeHidden();
    expect(navigations).toEqual([]);
  });

  test("a name with HTML-like characters and quotes is shown on hover as literal text", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Bold</b> & "quoted" 'x' ${uniqueName("markup")}`;
    const stored = await createItem(name);
    expect(stored.name).toBe(name);

    await page.goto(`${baseUrl}/items`);
    const item = itemNamed(page, name);
    await expect(item).toHaveCount(1);
    await item.hover();
    await expect(item).toHaveAttribute("title", name);
    await expect(item).toHaveText(name, { useInnerText: true });
    await expect.poll(() => item.evaluate((el) => el.childElementCount)).toBe(0);
    await expect.poll(() => page.getByTestId("items-list").evaluate((el) => el.getElementsByTagName("b").length)).toBe(0);
  });

  test("every item in the list shows its own name on hover", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const names = [uniqueName("Every hover one"), uniqueName("Every hover two"), uniqueName("Every hover three")];
    const created = [];
    for (const name of names) created.push(await createItem(name));

    await page.goto(`${baseUrl}/items`);
    const items = page.getByTestId("item");
    for (const name of names) await expect(itemNamed(page, name)).toHaveCount(1);

    // Each of this test's items shows its own name on hover.
    for (const name of names) {
      const item = itemNamed(page, name);
      await item.hover();
      await expect(item).toHaveAttribute("title", name);
    }

    // Every entry on the page has a title equal to its own text.
    const pairs = await items.evaluateAll((els) => els.map((el) => ({ text: el.textContent, title: el.getAttribute("title") })));
    expect(pairs.length).toBeGreaterThanOrEqual(3);
    for (const pair of pairs) expect(pair.title).toBe(pair.text);

    // The page lists this test's items in the order GET /api/items gives them (by id).
    const shown = pairs.map((p) => p.text).filter((t) => names.includes(t as string));
    const ids = new Set(created.map((c) => c.id));
    const apiOrder = (await listItems()).filter((i) => ids.has(i.id)).map((i) => i.name);
    expect(apiOrder).toEqual(names);
    expect(shown).toEqual(apiOrder);
  });
});
