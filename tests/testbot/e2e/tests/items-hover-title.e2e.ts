// The Items page gives each list entry a hover title equal to the item's full name.
// Drafted with the Skyramp walk helper, then fitted to the ItemsPage page object.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, runId } from "../support/items-page";

test.describe("Items page hover title", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15_000);
  });

  test("every item listed on load has a hover title equal to its name, in API order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const id = runId();
    const alpha = await createItem(request, `Hover alpha ${id}`);
    const beta = await createItem(request, `Hover beta ${id}`);
    const before = await listItems(request);

    await items.goto();
    await expect(items.item(alpha.name)).toHaveCount(1);
    await expect(items.item(beta.name)).toHaveCount(1);

    for (const name of [alpha.name, beta.name]) {
      const li = items.item(name);
      await expect.soft(li).toHaveAttribute("title", name);
      await li.hover();
      await expect.soft(li).toHaveAttribute("title", name);
      await expect.soft(li).toHaveText(name);
    }

    // The list keeps one entry per API item, in id order, its text the name and its title the same name.
    // Items other tests add later can only follow these (ids grow), so the page must equal the API's first entries.
    const entries = await items.entries();
    const after = await listItems(request);
    expect(entries.length).toBeGreaterThanOrEqual(before.length);
    expect(entries.map((e) => e.text)).toEqual(after.slice(0, entries.length).map((i) => i.name));
    expect(entries.map((e) => e.title)).toEqual(after.slice(0, entries.length).map((i) => i.name));
    const alphaAt = entries.findIndex((e) => e.text === alpha.name);
    expect(entries[alphaAt + 1]).toEqual({ text: beta.name, title: beta.name });
  });

  test("a 300-character name is given whole in the hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = "L".repeat(290) + runId();
    expect(name).toHaveLength(300);
    await createItem(request, name);

    await items.goto();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    expect(await li.getAttribute("title")).toHaveLength(300);
  });

  test("an item added through the form gets its hover title without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const id = runId();
    const typed = `  Form item ${id}  `;
    const stored = `Form item ${id}`;

    await items.goto();
    await expect(items.list).toBeVisible();
    await items.nameInput.fill(typed);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    expect(response.status()).toBe(201);

    const li = items.item(stored);
    await expect(li).toHaveCount(1);
    await expect.soft(li).toHaveAttribute("title", stored);
    // The new entry is the last one: the order is what this checks.
    await expect.soft.poll(async () => (await items.entries()).at(-1)).toEqual({ text: stored, title: stored });
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();

    const entries = await items.entries();
    for (const e of entries) expect.soft(e.title, `title of ${JSON.stringify(e.text)}`).toBe(e.text);
  });

  test("a name with markup and quotes is shown literally in the hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `<b>Bold</b> & "q" 'x' ${runId()}`;
    await createItem(request, name);

    await items.goto();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
    await expect.soft(li).toHaveText(name);
    expect.soft(await li.evaluate((el) => el.children.length)).toBe(0);
  });
});
