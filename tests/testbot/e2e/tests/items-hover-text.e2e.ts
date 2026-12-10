import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItemNames, runId } from "../pages/items-page";

// Items are never deleted (the app has no delete endpoint), so every name carries a run id
// and each check finds its item by that exact full name.

test.describe("Items page hover text", () => {
  test("every listed item has its own full name as its title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    const alpha = `Alpha item ${id}`;
    const beta = `Beta item ${id}`;
    await createItem(request, alpha);
    await createItem(request, beta);

    const items = new ItemsPage(page);
    await items.goto();
    await items.expectHoverTitle(alpha);
    await items.expectHoverTitle(beta);
    // Hovering one item does not change the other's title.
    await expect(items.itemNamed(alpha)).toHaveAttribute("title", alpha);
  });

  test("an item added through the form shows its full name on hover without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Hover check ${runId()}`;
    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.nameInput).toBeVisible();

    await items.nameInput.fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    await items.expectHoverTitle(name);
    await expect(items.nameInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });

  test("a 300-character name is given in full on hover", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Long ${runId()} `.padEnd(300, "x");
    expect(name).toHaveLength(300);
    const stored = await createItem(request, name);
    expect(stored.name).toBe(name);

    const items = new ItemsPage(page);
    await items.goto();
    await items.expectHoverTitle(name);
    const title = await items.itemNamed(name).getAttribute("title");
    expect(title).toHaveLength(300);
    expect(title).toBe(name);
  });

  test("a name with markup and quotes is shown on hover as the literal name", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Bold</b> "quoted" & 'single' ${runId()}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    await items.expectHoverTitle(name);
    const item = items.itemNamed(name);
    // No element (a <b> or any other) is created inside the list item.
    expect(await item.evaluate((el) => el.childElementCount)).toBe(0);
  });

  test("a name entered with surrounding spaces shows the trimmed name on hover", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Padded ${runId()}`;
    const typed = `   ${name}   `;
    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.nameInput).toBeVisible();

    await items.nameInput.fill(typed);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    expect(response.status()).toBe(201);

    await items.expectHoverTitle(name);
    await expect(items.nameInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });

  test("the list keeps each item's visible name, test id and the API's order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    const first = `Order first ${id}`;
    const second = `Order second ${id}`;
    await createItem(request, first);
    await createItem(request, second);

    const items = new ItemsPage(page);
    // Other tests may add items meanwhile: retry until a page load and an API read agree.
    await expect(async () => {
      await items.goto();
      await expect(items.itemNamed(second)).toHaveCount(1);
      const shown = (await items.textsAndTitles()).map((i) => i.text);
      const apiNames = await listItemNames(request);
      expect(shown).toHaveLength(apiNames.length);
      expect(shown).toEqual(apiNames);
    }).toPass({ timeout: 20_000 });

    const shown = (await items.textsAndTitles()).map((i) => i.text);
    expect(shown.indexOf(first)).toBeGreaterThanOrEqual(0);
    expect(shown.indexOf(second)).toBe(shown.indexOf(first) + 1);
    // Every li in the list is an item: the test id is on each of them.
    expect(await page.getByTestId("items-list").evaluate((el) => el.childElementCount)).toBe(shown.length);
  });

  test("each listed item's title equals its own text and no two share a title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const id = runId();
    const names = [`Distinct one ${id}`, `Distinct two ${id}`, `Distinct three ${id}`];
    for (const name of names) await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    for (const name of names) await expect(items.itemNamed(name)).toHaveCount(1);

    const all = await items.textsAndTitles();
    for (const { text, title } of all) expect(title).toBe(text);
    const ours = all.filter((i) => names.includes(i.text)).map((i) => i.title);
    expect(ours).toEqual(names);
    expect(new Set(ours).size).toBe(3);
  });
});
