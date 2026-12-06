import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, createItem, runId } from "../pages/items-page";

test.describe("Items page: full item name on hover", () => {
  test("items stored before the page loads each carry a title equal to their full name", async ({ page, request }) => {
    const id = runId();
    const alpha = await createItem(request, `Hover alpha ${id}`);
    const beta = await createItem(request, `Hover beta ${id}`);
    const items = new ItemsPage(page);
    const stored = await items.open();

    for (const item of [alpha, beta]) {
      const entry = items.item(item.name);
      await expect(entry).toHaveCount(1);
      await entry.hover();
      await expect(entry).toHaveAttribute("title", item.name);
    }
    // Every entry, not only the seeded ones: text and title both equal the stored name, in id order.
    await items.expectListMatches(stored);
  });

  test("an item added through the form carries the title as soon as it appears, without a reload", async ({ page }) => {
    const name = `Hover added ${runId()}`;
    const items = new ItemsPage(page);
    await items.open();
    let navigated = false;
    page.on("framenavigated", (f) => { if (f === page.mainFrame()) navigated = true; });

    const { post, reload } = await items.addItem(name);
    checkRequestPayload(post.request().postDataJSON(), { name });
    expect(post.status()).toBe(201);

    const entry = items.item(name);
    await expect(entry).toHaveText(name);
    await expect.poll(async () => (await items.itemTexts()).at(-1)).toBe(name);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    expect(reload[reload.length - 1].name).toBe(name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
    expect(navigated).toBe(false);
  });

  test("a long item name is carried whole in the title", async ({ page }) => {
    const id = runId();
    const prefix = `Hover long ${id} `;
    const name = prefix + "x".repeat(300 - prefix.length);
    expect(name.length).toBe(300);
    const items = new ItemsPage(page);
    await items.open();

    const { post } = await items.addItem(name);
    checkRequestPayload(post.request().postDataJSON(), { name });
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    const title = await entry.getAttribute("title");
    expect(title?.length).toBe(300);
  });

  test("a name with markup-like and special characters is shown in the title as literal text", async ({ page, request }) => {
    const name = `<b>Bold</b> & "quoted" 'single' café 🚀 ${runId()}`;
    await createItem(request, name);
    const items = new ItemsPage(page);
    await items.open();

    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", name);
    expect(await entry.evaluate((el) => el.textContent)).toBe(name);
    expect(await entry.evaluate((el) => el.childElementCount)).toBe(0);
  });

  test("a name entered with surrounding spaces is shown on hover as the trimmed name it was saved with", async ({ page, request }) => {
    const trimmed = `Padded name ${runId()}`;
    const items = new ItemsPage(page);
    await items.open();

    const { post } = await items.addItem(`   ${trimmed}   `);
    checkRequestPayload(post.request().postDataJSON(), { name: `   ${trimmed}   ` });
    const saved = (await post.json()) as { id: number; name: string };
    const fromApi = ((await (await request.get(`${baseUrl}/api/items`)).json()) as { id: number; name: string }[])
      .find((i) => i.id === saved.id);
    expect(fromApi?.name).toBe(trimmed);

    const entry = items.item(trimmed);
    await expect(entry).toHaveCount(1);
    await entry.hover();
    await expect(entry).toHaveAttribute("title", trimmed);
    expect(await entry.evaluate((el) => el.textContent)).toBe(trimmed);
  });

  test("the list shows every stored item name as its text, in GET /api/items order, each with data-testid=item", async ({ page, request }) => {
    const id = runId();
    await createItem(request, `List order a ${id}`);
    await createItem(request, `List order b ${id}`);
    const items = new ItemsPage(page);
    const stored = await items.open();

    const names = stored.map((i) => i.name);
    await expect(items.items).toHaveCount(names.length);
    expect(await items.items.evaluateAll((els) => els.map((el) => el.textContent))).toEqual(names);
    const mine = names.filter((n) => n.endsWith(id));
    expect(mine).toEqual([`List order a ${id}`, `List order b ${id}`]);
  });
});
