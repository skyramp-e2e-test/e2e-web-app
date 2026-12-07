// Each item on the Items page shows its full name on hover (the li's title attribute).
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage } from "../pages/items-page";
import { appUrl, uniqueMarker } from "../pages/test-data";

test.use({ baseURL: appUrl, viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test("an item stored before the page loads shows its full name on hover", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = `Hover seed ${uniqueMarker()}`;

  await test.step("seed the item through POST /api/items", async () => {
    const created = await request.post(`${appUrl}/api/items`, { data: { name } });
    expect(created.status()).toBe(201);
    expect((await created.json()).name).toBe(name);
  });

  const loaded = await test.step("open /items", async () => items.open());

  await test.step("hover the seeded item: its title is its exact name", async () => {
    const seeded = items.item(name);
    await expect(seeded).toHaveCount(1);
    await seeded.hover();
    await expect.soft(seeded).toHaveAttribute("title", name);
    await expect.soft(seeded).toHaveText(name);
  });

  await test.step("every listed item's title equals its name from GET /api/items and its visible text", async () => {
    expect(loaded.map((i) => i.name)).toContain(name);
    await expect(items.items).toHaveCount(loaded.length);
    const rendered = await items.items.evaluateAll((lis) =>
      lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })),
    );
    expect(rendered).toEqual(loaded.map((i) => ({ title: i.name, text: i.name })));
  });
});

test("an item added through the form shows its full name on hover without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = `Hover added ${uniqueMarker()}`;
  await items.open();

  await test.step("add the item through the Add item form", async () => {
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
  });

  await test.step("the new item's text and title are both the submitted name", async () => {
    const added = items.item(name);
    await expect(added).toHaveCount(1);
    await added.hover();
    await expect.soft(added).toHaveAttribute("title", name);
    await expect.soft(added).toHaveText(name);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});

test("a 300-character item name is given in full in the hover text", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = `Long-${uniqueMarker()}`.padEnd(300, "x");
  expect(name).toHaveLength(300);
  await items.open();

  await test.step("add the long name through the form", async () => {
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
  });

  await test.step("the title holds all 300 characters", async () => {
    const added = items.item(name);
    await expect(added).toHaveCount(1);
    await added.hover();
    await expect(added).toHaveAttribute("title", name);
    expect(await added.getAttribute("title")).toHaveLength(300);
  });
});

test("a name with HTML-like and quote characters is shown on hover as the literal name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const name = `Tag <b>bold</b> & "quoted" 'apos' ${uniqueMarker()}`;
  await items.open();

  await test.step("add the name through the form", async () => {
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
  });

  await test.step("the title and text are the literal name and no markup is rendered", async () => {
    const added = items.item(name);
    await expect(added).toHaveCount(1);
    await added.hover();
    await expect.soft(added).toHaveAttribute("title", name);
    expect.soft(await added.evaluate((li) => li.textContent)).toBe(name);
    await expect.soft(added.locator("*")).toHaveCount(0);
  });
});

test("a name typed with surrounding spaces is shown on hover as stored, trimmed", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const items = new ItemsPage(page);
  const stored = `Padded ${uniqueMarker()}`;
  const typed = `   ${stored}   `;
  await items.open();

  await test.step("add the padded name through the form", async () => {
    const response = await items.add(typed);
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(stored);
  });

  await test.step("the title is the trimmed name and matches the visible text", async () => {
    const added = items.item(stored);
    await expect(added).toHaveCount(1);
    await added.hover();
    await expect.soft(added).toHaveAttribute("title", stored);
    expect.soft(await added.evaluate((li) => li.textContent)).toBe(stored);
  });
});
