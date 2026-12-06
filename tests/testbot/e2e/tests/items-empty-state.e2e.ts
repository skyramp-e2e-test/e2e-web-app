// Items page: empty-state message, list and add form (EWA-8 AC1-AC2, Confluence page 1736705 AC1,
// requirements.csv AC1, Pasted text AC1-AC2). Recorded with the Skyramp walk helper, then extended.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, createItem, uniqueName } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

let items: ItemsPage;

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  items = new ItemsPage(page);
});

test("shows No items yet and no rows when the list is empty", async () => {
  // EWA-8 AC1, Confluence page 1736705 AC1: the shared app keeps items, so the list answers [].
  await items.stubEmptyList();
  await items.open();
  await expect(items.emptyMessage).toBeVisible();
  await expect(items.emptyMessage).toHaveText("No items yet");
  await expect(items.page.getByText("No items yet", { exact: true })).toBeVisible();
  await expect(items.rows).toHaveCount(0);
});

test("a refused blank add keeps the empty-state message", async () => {
  // EWA-8 AC1: the POST reaches the real app, which answers 400 to a whitespace-only name.
  await items.stubEmptyList();
  await items.open();
  await expect(items.emptyMessage).toBeVisible();
  await items.nameInput.fill("   ");
  const added = items.waitForAdd();
  await items.addButton.click();
  const res = await added;
  checkRequestPayload(res.request().postDataJSON(), { name: "   " });
  expect(res.status()).toBe(400);
  await expect(items.error).toBeVisible();
  await expect(items.error).toHaveText("name is required");
  await expect(items.emptyMessage).toBeVisible();
  await expect(items.emptyMessage).toHaveText("No items yet");
  await expect(items.rows).toHaveCount(0);
});

test("adding the first item hides No items yet without a reload", async () => {
  // EWA-8 AC2: only the first GET is stubbed empty; the reload after the add reaches the real app.
  const name = uniqueName("Empty-state item");
  await items.stubEmptyList(1);
  await items.open();
  await expect(items.emptyMessage).toBeVisible();
  await expect(items.rows).toHaveCount(0);
  await items.nameInput.fill(name);
  const added = items.waitForAdd();
  const relisted = items.waitForList();
  await items.addButton.click();
  checkRequestPayload((await added).request().postDataJSON(), { name });
  await relisted;
  await expect(items.row(name)).toHaveCount(1);
  await expect(items.row(name)).toBeVisible();
  await expect(items.emptyMessage).toBeHidden();
});

test("No items yet is not shown when items are stored, before and after a reload", async ({ request }) => {
  // EWA-8 AC2
  const name = uniqueName("Preexisting");
  await createItem(request, name);
  await items.open();
  await expect(items.row(name)).toHaveCount(1);
  await expect(items.emptyMessage).toBeHidden();
  const relisted = items.waitForList();
  await items.page.reload();
  await relisted;
  await expect(items.row(name)).toHaveCount(1);
  await expect(items.emptyMessage).toBeHidden();
});

test("lists every stored item's name in the order the API returns them", async ({ request }) => {
  // Confluence page 1736705 AC1
  const a = uniqueName("Item A");
  const b = uniqueName("Item B");
  const createdA = await createItem(request, a);
  const createdB = await createItem(request, b);
  const listed = items.waitForList();
  await items.page.goto(`${baseUrl}/items`);
  const apiItems = (await (await listed).json()) as { id: number; name: string }[];
  const apiNames = apiItems.map((i) => i.name);
  // The rows are exactly the names the page's own GET /api/items returned, one each, same order.
  await expect(items.rows).toHaveText(apiNames);
  const ids = apiItems.map((i) => i.id);
  expect(ids).toEqual([...ids].sort((x, y) => x - y));
  const rowTexts = await items.rows.allTextContents();
  expect(rowTexts.filter((t) => t === a || t === b)).toEqual([a, b]);
  expect(rowTexts.indexOf(a)).toBe(apiItems.findIndex((i) => i.id === createdA.id));
  expect(rowTexts.indexOf(b)).toBe(apiItems.findIndex((i) => i.id === createdB.id));
  await expect(items.emptyMessage).toBeHidden();
});

test("Add item appends the trimmed name, clears the field and keeps it after a reload", async () => {
  // requirements.csv AC1
  const name = uniqueName("Lamp");
  await items.open();
  await items.nameInput.fill(`  ${name}  `);
  const added = items.waitForAdd();
  const relisted = items.waitForList();
  await items.addButton.click();
  const res = await added;
  checkRequestPayload(res.request().postDataJSON(), { name: `  ${name}  ` });
  expect(res.status()).toBe(201);
  const listed = (await (await relisted).json()) as { id: number; name: string }[];
  // The added item is the newest, so the list the page reloaded ends with it.
  expect(listed[listed.length - 1].name).toBe(name);
  await expect(items.rows).toHaveText(listed.map((i) => i.name));
  await expect(items.row(name)).toHaveCount(1);
  await expect(items.nameInput).toHaveValue("");
  await expect(items.error).toBeHidden();
  await expect(items.emptyMessage).toBeHidden();
  const reloaded = items.waitForList();
  await items.page.reload();
  await reloaded;
  await expect(items.row(name)).toHaveCount(1);
  await expect(items.emptyMessage).toBeHidden();
});

test("shows the item name input and the submit button", async () => {
  // Pasted text AC1
  await items.open();
  await expect(items.nameInput).toBeVisible();
  await expect(items.nameInput).toBeEditable();
  await expect(items.addButton).toBeVisible();
  await expect(items.addButton).toHaveText("Add item");
});

test("shows the expected main page heading", async () => {
  // Pasted text AC2
  await items.open();
  await expect(items.heading).toHaveCount(1);
  await expect(items.heading).toBeVisible();
  await expect(items.page.getByRole("heading", { level: 1 })).toHaveText(["Items"]);
});
