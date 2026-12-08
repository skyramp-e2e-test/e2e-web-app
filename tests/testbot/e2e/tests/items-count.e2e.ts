// The item count on the Items page (/items): "<N> items", or "1 item" for exactly one.
// Drafted from Skyramp walks of /items, then extended to check every part of each case.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, countText, uniqueName } from "../items-page";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("on load the count reads \"<N> items\" for the items the app holds", async ({ page, request }) => {
  const names = [uniqueName("count-load-a"), uniqueName("count-load-b")];
  for (const name of names) {
    const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
    expect(res.status()).toBe(201);
  }
  const items = new ItemsPage(page);

  const loaded = await items.open();
  const n = loaded.length;
  expect(loaded.map((i) => i.name)).toEqual(expect.arrayContaining(names));
  expect(n).toBeGreaterThanOrEqual(2);

  await expect(items.count).toBeVisible();
  await expect(items.count).toHaveText(`${n} items`);
  await expect(items.rows).toHaveCount(n);
});

test("with exactly one item the count reads \"1 item\"", async ({ page }) => {
  const items = new ItemsPage(page);
  await page.route(`${baseUrl}/api/items`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: [{ id: 1, name: "Only", created_at: "2026-01-01T00:00:00Z" }] })
      : route.continue(),
  );

  await items.open();

  await expect(items.count).toHaveText("1 item");
  await expect(items.rows).toHaveCount(1);
  await expect(items.rows).toHaveText(["Only"]);
});

test("with no items the count reads \"0 items\"", async ({ page }) => {
  const items = new ItemsPage(page);
  await page.route(`${baseUrl}/api/items`, (route) =>
    route.request().method() === "GET" ? route.fulfill({ json: [] }) : route.continue(),
  );

  await items.open();

  await expect(items.count).toHaveText("0 items");
  await expect(items.rows).toHaveCount(0);
});

test("adding an item through the form raises the count by one without a reload", async ({ page }) => {
  const items = new ItemsPage(page);
  const name = uniqueName("count-add");

  const before = await items.open();
  const n = before.length;
  await expect(items.count).toHaveText(countText(n));
  await expect(items.rows).toHaveCount(n);

  // Marks this document: a full reload would drop the marker.
  await page.evaluate(() => { (window as unknown as { noReload: boolean }).noReload = true; });
  const urlBefore = page.url();

  await items.nameInput.fill(name);
  const posted = items.nextItemsPost();
  const reloaded = items.nextItemsLoad();
  await items.addButton.click();
  const post = await posted;
  checkRequestPayload(post.request().postDataJSON(), { name });
  expect(post.status()).toBe(201);
  await reloaded;

  await expect(items.count).toHaveText(countText(n + 1));
  await expect(items.rows).toHaveCount(n + 1);
  await expect(items.rows).toHaveText([...before.map((i) => i.name), name]);
  await expect(items.nameInput).toHaveValue("");
  await expect(items.error).toBeHidden();
  expect(page.url()).toBe(urlBefore);
  expect(await page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);

  const after = await items.reload();
  expect(after.length).toBe(n + 1);
  await expect(items.count).toHaveText(countText(n + 1));
  await expect(items.rows).toHaveCount(n + 1);
  await expect(items.rows).toHaveText([...before.map((i) => i.name), name]);
});

test("a refused add of a blank name leaves the count as it was", async ({ page }) => {
  const items = new ItemsPage(page);

  const before = await items.open();
  const n = before.length;
  const text = countText(n);
  await expect(items.count).toHaveText(text);
  await expect(items.rows).toHaveCount(n);

  await items.nameInput.fill("   ");
  const posted = items.nextItemsPost();
  await items.addButton.click();
  const post = await posted;
  checkRequestPayload(post.request().postDataJSON(), { name: "   " });
  expect(post.status()).toBe(400);

  await expect(items.error).toBeVisible();
  await expect(items.error).toHaveText("name is required");
  await expect(items.count).toHaveText(text);
  await expect(items.rows).toHaveCount(n);

  const after = await items.reload();
  expect(after.length).toBe(n);
  await expect(items.count).toHaveText(text);
  await expect(items.rows).toHaveCount(n);
});
