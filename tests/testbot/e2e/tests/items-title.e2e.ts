// Items page: each item shows its full stored name as its hover tooltip (the li's title).
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, runTag } from "../items-page";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

/** Adds an item through the form, checking the POST body it sends, and waits for the list to grow by one. */
async function addThroughForm(items: ItemsPage, typed: string): Promise<void> {
  const before = await items.items.count();
  await items.newItem.fill(typed);
  const responsePromise = items.page.waitForResponse(
    (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
  );
  await items.addItem.click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: typed });
  expect(response.status()).toBe(201);
  await expect(items.items).toHaveCount(before + 1);
}

test("items stored before the page opens show their full name on hover", async ({ page }) => {
  const tag = runTag();
  const seeds = [`Hover seed A ${tag}`, `Hover seed B ${tag}`];
  for (const name of seeds) {
    const res = await page.request.post(`${baseUrl}/api/items`, { data: { name } });
    expect(res.status()).toBe(201);
  }
  const items = new ItemsPage(page);
  await items.open();

  await items.expectListMatchesApi();
  for (const name of seeds) {
    const li = items.itemNamed(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect(li).toHaveAttribute("title", name);
    await expect(items.page.getByTitle(name, { exact: true })).toHaveText(name);
    await expect(items.page.getByTitle(name, { exact: true })).toHaveAttribute("data-testid", "item");
  }
});

test("an item added through the form shows its full name on hover without a reload", async ({ page }) => {
  const name = `Hover added ${runTag()}`;
  const items = new ItemsPage(page);
  await items.open();
  await expect(items.list).toBeVisible();

  await addThroughForm(items, name);
  await items.expectLastRendered(name);
  const added = items.itemNamed(name);
  await expect(added).toHaveText(name);
  await expect(added).toHaveAttribute("title", name);
  await expect(items.newItem).toHaveValue("");
  await expect(items.error).toBeHidden();
});

test("a 300-character name is not cut short in the tooltip", async ({ page }) => {
  const head = `Long-${runTag()}-`;
  const name = head + "x".repeat(300 - head.length);
  expect(name).toHaveLength(300);
  const items = new ItemsPage(page);
  await items.open();

  await addThroughForm(items, name);
  await items.expectLastRendered(name);
  const added = items.itemNamed(name);
  await expect(added).toHaveText(name);
  await expect(added).toHaveAttribute("title", name);
  expect((await added.getAttribute("title"))?.length).toBe(300);

  await items.page.reload();
  const reloaded = items.itemNamed(name);
  await expect(reloaded).toHaveCount(1);
  await expect(reloaded).toHaveAttribute("title", name);
});

test("a name with markup and quotes shows literally in the tooltip", async ({ page }) => {
  const name = `<b>Tom & "Jerry's"</b> ${runTag()}`;
  const items = new ItemsPage(page);
  await items.open();

  await addThroughForm(items, name);
  await items.expectLastRendered(name);
  const added = items.itemNamed(name);
  await expect(added).toHaveAttribute("title", name);
  await expect(added).toHaveText(name);
  expect(await added.textContent()).toBe(name);
  expect(await added.evaluate((li) => li.querySelectorAll("b").length)).toBe(0);
  expect(await added.evaluate((li) => li.childElementCount)).toBe(0);
});

test("the tooltip holds the trimmed name the server stores", async ({ page }) => {
  const trimmed = `Padded name ${runTag()}`;
  const items = new ItemsPage(page);
  await items.open();

  await addThroughForm(items, `   ${trimmed}   `);
  const stored = await items.storedItems();
  expect(stored[stored.length - 1].name).toBe(trimmed);
  await items.expectLastRendered(trimmed);
  const added = items.itemNamed(trimmed);
  await expect(added).toHaveAttribute("title", trimmed);
  expect(await added.textContent()).toBe(trimmed);
});
