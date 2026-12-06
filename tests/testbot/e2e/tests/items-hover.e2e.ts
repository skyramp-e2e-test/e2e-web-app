// Items page: each item shows its full name on hover (its title), and the list still renders as before.
import { test, expect, type Page } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, uniqueName } from "../pages/items-page";

test.describe.configure({ timeout: 60_000 });

async function openItems(page: Page): Promise<ItemsPage> {
  const items = new ItemsPage(newSkyrampPlaywrightPage(page));
  await items.open();
  return items;
}

/** Adds an item through the form and checks the POST it sends carries the typed name. */
async function addThroughForm(items: ItemsPage, name: string): Promise<void> {
  await items.newItemInput.fill(name);
  const posted = items.page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
  );
  await items.addItemButton.click();
  const response = await posted;
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect(response.status()).toBe(201);
}

test("a long item name is shown whole, untruncated, on hover", async ({ page, request }) => {
  const name = uniqueName("Hover long", 200);
  expect(name).toHaveLength(200);
  await createItem(request, name);

  const items = await openItems(page);
  const li = items.item(name);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveAttribute("data-testid", "item");
  await expect(li).toHaveAttribute("title", name);
  expect(await li.getAttribute("title")).toHaveLength(200);

  await li.hover();
  await expect(li).toHaveAttribute("title", name);
  await expect(items.page.getByTitle(name, { exact: true })).toHaveCount(1);
});

test("every item shows its own name on hover", async ({ page, request }) => {
  const names = [uniqueName("Hover each A"), uniqueName("Hover each B"), uniqueName("Hover each C")];
  for (const name of names) await createItem(request, name);

  const items = await openItems(page);
  expect(await items.items.count()).toBeGreaterThanOrEqual(3);
  await items.expectEveryTitleEqualsText();

  for (const name of names) {
    await expect(items.page.getByTitle(name, { exact: true })).toHaveCount(1);
    await expect(items.item(name)).toHaveAttribute("title", name);
  }
  const titles = await Promise.all(names.map((n) => items.item(n).getAttribute("title")));
  expect(titles).toEqual(names);
  expect(new Set(titles).size).toBe(3);
});

test("an item added through the form shows its full name on hover without a reload, and after one", async ({ page }) => {
  const name = uniqueName("Hover form", 120);
  const items = await openItems(page);

  await test.step("add the item through the form", async () => {
    await addThroughForm(items, name);
    await expect(items.item(name)).toHaveCount(1);
    // The new item is the last in the list: the order is what this checks.
    await expect.poll(async () => (await items.textsAndTitles()).at(-1)).toEqual({ text: name, title: name });
    await expect(items.item(name)).toHaveAttribute("title", name);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });

  await test.step("reload and check the title is still there", async () => {
    await items.open();
    await expect(items.item(name)).toHaveCount(1);
    await expect(items.item(name)).toHaveAttribute("title", name);
  });
});

test("a name with HTML-like and special characters shows literally on hover", async ({ page, request }) => {
  const name = `<b>Bold</b> & "quotes" 'x' — ünïcödé <script> ${uniqueName("special")}`;
  await createItem(request, name);

  const items = await openItems(page);
  const li = items.item(name);
  await expect(li).toHaveCount(1);
  await expect(li).toHaveAttribute("title", name);
  await expect(li).toHaveText(name);
  expect(await li.evaluate((el) => el.children.length)).toBe(0);
});

test("the list renders one item per API item, its name as text, in the API's order", async ({ page, request }) => {
  const name = uniqueName("Hover render");
  const created = await createItem(request, name);

  const items = new ItemsPage(newSkyrampPlaywrightPage(page));
  const fromApi = await items.open();

  expect(fromApi.map((i) => i.id)).toEqual([...fromApi].map((i) => i.id).sort((a, b) => a - b));
  expect(fromApi.filter((i) => i.id === created.id)).toEqual([expect.objectContaining({ id: created.id, name })]);
  await expect(items.items).toHaveCount(fromApi.length);
  await expect(items.items).toHaveText(fromApi.map((i) => i.name));
  // Every list entry is a data-testid=item: as many list items in the list as test-id items.
  await expect(items.list.getByRole("listitem")).toHaveCount(fromApi.length);
});

test("items loaded with the page and items added after it both show their names on hover", async ({ page, request }) => {
  const seeded = uniqueName("Hover seeded");
  const added = uniqueName("Hover added");
  await createItem(request, seeded);

  const items = await openItems(page);
  await expect(items.item(seeded)).toHaveAttribute("title", seeded);

  await addThroughForm(items, added);
  await expect(items.item(added)).toHaveCount(1);
  await expect(items.item(added)).toHaveAttribute("title", added);
  await expect(items.item(seeded)).toHaveAttribute("title", seeded);
  await items.expectEveryTitleEqualsText();
});
