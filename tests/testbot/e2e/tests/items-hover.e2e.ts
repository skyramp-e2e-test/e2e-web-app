// Each item on /items shows its full name on hover (the li's title attribute).
// Items are made with unique names; the app has no endpoint that deletes an item, so they stay.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, createItem, uniqueSuffix } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("items already in the list show their full name on hover", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = uniqueSuffix();
  const names = [`Hover A ${ts}`, `Hover B ${ts}`];
  const created = [];
  for (const name of names) created.push(await createItem(request, name));

  const items = new ItemsPage(page);
  await items.goto();

  for (const name of names) {
    const row = items.row(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute("title", name);
  }

  // Every row's title is its own visible text.
  const rows = await items.titlesAndTexts();
  expect(rows.length).toBeGreaterThanOrEqual(2);
  for (const { title, text } of rows) expect.soft(title).toBe(text);

  // The two rows read the names GET /api/items returns for them, in its order.
  const apiItems: { id: number; name: string }[] = await (await request.get(`${baseUrl}/api/items`)).json();
  const apiNames = apiItems.filter((i) => created.some((c) => c.id === i.id)).map((i) => i.name);
  expect(apiNames).toEqual(names);
  const pageTitles = rows.map((r) => r.title).filter((t) => t !== null && names.includes(t));
  expect(pageTitles).toEqual(apiNames);
});

test("an item added through the form shows its trimmed full name on hover, before and after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Hover new ${uniqueSuffix()}`;
  const items = new ItemsPage(page);
  await items.goto();

  const response = await items.add(`  ${name}  `);
  checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
  expect(response.status()).toBe(201);

  const row = items.row(name);
  await expect(row).toHaveCount(1);
  await row.hover();
  await expect(row).toHaveText(name);
  await expect(row).toHaveAttribute("title", name);
  await expect(items.newItem).toHaveValue("");
  await expect(items.error).toBeHidden();

  await items.goto();
  await expect(row).toHaveCount(1);
  await row.hover();
  await expect(row).toHaveText(name);
  await expect(row).toHaveAttribute("title", name);
});

test("a 5000-character item name is shown in full on hover", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const suffix = uniqueSuffix().slice(-10).padStart(10, "0");
  const name = "L".repeat(4990) + suffix;
  expect(name).toHaveLength(5000);
  const stored = await createItem(request, name);
  expect(stored.name).toBe(name);

  const items = new ItemsPage(page);
  await items.goto();
  const row = items.row(suffix);
  await expect(row).toHaveCount(1);
  await row.hover();
  await expect(row).toHaveAttribute("title", name);
  expect(await row.getAttribute("title")).toHaveLength(5000);
});

test("names with markup, quotes and non-ASCII characters are shown on hover exactly as typed", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = uniqueSuffix();
  const names = [`<b>bold</b> & "quoted" 'x' ${ts}`, `Café 東京 🚀 ${ts}`];
  const items = new ItemsPage(page);
  await items.goto();

  for (const name of names) {
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    await expect(items.newItem).toHaveValue("");
  }

  await items.goto();
  for (const name of names) {
    const row = items.row(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    await expect(row).toHaveText(name);
    await expect.poll(() => row.evaluate((li) => li.childElementCount)).toBe(0);
  }
});
