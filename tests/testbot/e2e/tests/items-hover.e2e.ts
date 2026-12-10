// Each item on /items shows its full name as its hover tooltip (title attribute).
// Drafted from Skyramp walk recordings, then extended with the hover and title checks.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItemThroughApi, listItemsThroughApi, runId } from "../items-page";

test.describe("items hover shows the full name", () => {
  test("items saved before the change show their exact name as the tooltip on page load", async ({ page, request }) => {
    const run = runId();
    const names = [`Hover-old-${run} alpha`, `Hover-old-${run} beta`];
    for (const name of names) await createItemThroughApi(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    const fromApi = (await listItemsThroughApi(request)).map((i) => i.name);

    for (const name of names) {
      await test.step(`hover ${name}`, async () => {
        expect(fromApi).toContain(name);
        const li = items.item(name);
        await expect(li).toHaveCount(1);
        await li.hover();
        await expect(li).toHaveAttribute("title", name);
        await expect(li).toHaveText(name);
      });
    }

    await test.step("every listed item has its own name as title", async () => {
      const listed = await items.textsAndTitles();
      expect(listed.length).toBeGreaterThanOrEqual(2);
      expect(listed.filter((l) => l.title !== l.text)).toEqual([]);
    });
  });

  test("an item added through the form shows its name as the tooltip without a reload", async ({ page, request }) => {
    const run = runId();
    const existing = `Hover-old-${run} existing`;
    const name = `Hover-new-${run}`;
    await createItemThroughApi(request, existing);

    const items = new ItemsPage(page);
    await items.goto();
    await expect(items.item(existing)).toHaveAttribute("title", existing);

    const body = await items.addItem(name);
    checkRequestPayload(body, { name });

    const added = items.item(name);
    await expect(added).toHaveText(name);
    await expect.poll(() => items.lastItemText()).toBe(name);
    await added.hover();
    await expect(added).toHaveAttribute("title", name);
    await expect(items.item(existing)).toHaveAttribute("title", existing);
    await expect(items.itemError).toBeHidden();
  });

  test("a 300-character name is shown in full on hover", async ({ page, request }) => {
    const prefix = `Hover-long-${runId()}-`;
    const name = prefix + "x".repeat(300 - prefix.length);
    expect(name).toHaveLength(300);
    await createItemThroughApi(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    const li = items.item(name);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    expect(await li.getAttribute("title")).toHaveLength(300);
  });

  test("a name with markup and special characters is shown literally on hover", async ({ page, request }) => {
    const name = `Hover-${runId()} <b>bold</b> & "quotes" 'apos'`;
    await createItemThroughApi(request, name);

    const items = new ItemsPage(page);
    await items.goto();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    expect(await items.childElementCount(li)).toBe(0);
  });

  test("a name entered with surrounding spaces shows the trimmed saved name on hover", async ({ page }) => {
    const name = `Hover-trim-${runId()}`;
    const items = new ItemsPage(page);
    await items.goto();

    const body = await items.addItem(`   ${name}   `);
    checkRequestPayload(body, { name: `   ${name}   ` });

    const added = items.item(name);
    await expect(added).toHaveText(name);
    await expect.poll(() => items.lastItemText()).toBe(name);
    expect(await added.textContent()).toBe(name);
    await added.hover();
    await expect(added).toHaveAttribute("title", name);
  });
});
