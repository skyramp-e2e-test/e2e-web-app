// Items page: each listed item carries its full name as its hover title (li.title).
// Drafted from Skyramp walk recordings, then strengthened by hand.
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";

const baseUrl = process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";
const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

type Item = { id: number; name: string };

function authHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// The app has no endpoint to delete items, so what these tests create stays; names carry runId to stay unique.
async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name }, headers: authHeaders() });
  expect(res.status()).toBe(201);
  const item = (await res.json()) as Item;
  expect(item.name).toBe(name);
  return item;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`, { headers: authHeaders() });
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

function itemRow(page: Page, name: string) {
  return page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
}

async function signIn(page: Page) {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (email === undefined || password === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  }
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
  return email;
}

// Every row's hover title equals its own visible text.
async function expectEveryTitleMatchesText(page: Page) {
  await expect
    .poll(async () =>
      page
        .getByTestId("items-list")
        .getByTestId("item")
        .evaluateAll((rows) => rows.filter((r) => r.getAttribute("title") !== r.textContent).length),
    )
    .toBe(0);
}

test.describe("Items page hover title", () => {
  test("every listed item carries its full name as its hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const names = [`Hover alpha ${runId}`, `Hover beta ${runId}`];
    const created = [];
    for (const name of names) created.push(await createItem(request, name));

    await page.goto(`${baseUrl}/items`);
    const apiItems = await listItems(request);
    for (const item of created) {
      const fromApi = apiItems.find((i) => i.id === item.id);
      expect(fromApi?.name).toBe(item.name);
      const row = itemRow(page, item.name);
      await expect(row).toHaveCount(1);
      await expect(row).toHaveText(fromApi!.name);
      await expect(row).toHaveAttribute("title", fromApi!.name);
    }
    await expectEveryTitleMatchesText(page);

    const hovered = itemRow(page, names[0]);
    await hovered.hover();
    await expect(hovered).toHaveAttribute("title", names[0]);
  });

  test("an item added through the form gets its trimmed name as hover title, before and after reload", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Padded hover item ${runId}`;
    await signIn(page);

    await page.getByLabel("New item").fill(`  ${name}  `);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    expect(response.status()).toBe(201);

    const row = itemRow(page, name);
    await expect(row).toHaveCount(1);
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute("title", name);
    await expect(page.getByLabel("New item")).toHaveValue("");
    await expect(page.getByTestId("item-error")).toBeHidden();

    const stored = (await listItems(request)).filter((i) => i.name === name);
    expect(stored).toHaveLength(1);

    await page.reload();
    await expect(row).toHaveCount(1);
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute("title", name);
  });

  test("a 300+ character name appears whole in the hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Long hover ${runId} ${"x".repeat(300)} END`;
    await createItem(request, name);

    await page.goto(`${baseUrl}/items`);
    const row = itemRow(page, `Long hover ${runId} `);
    await expect(row).toHaveCount(1);
    await expect(row).toHaveAttribute("title", name);
    const title = await row.getAttribute("title");
    expect(title).toHaveLength(name.length);
    expect(title?.endsWith(" END")).toBe(true);
    await expect(row).toHaveText(name);
  });

  test("a name with markup and quotes appears literally in the hover title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Probe ${runId} <b>"q"</b> & 's'`;
    await createItem(request, name);

    await page.goto(`${baseUrl}/items`);
    const row = itemRow(page, `Probe ${runId} `);
    await expect(row).toHaveCount(1);
    await expect(row).toHaveAttribute("title", name);
    await expect(row).toHaveText(name);
    await expect(row).toHaveJSProperty("childElementCount", 0);
  });

  test("sign in, add a long-named item and hover it to read its full name", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Hover walk item with a deliberately long name ${runId} ${"abcdefghij".repeat(8)} END`;
    const row = itemRow(page, name);
    let email = "";

    await test.step("1. sign in at /login", async () => {
      email = await signIn(page);
    });

    await test.step("2. add the long item name with surrounding spaces", async () => {
      await page.getByLabel("New item").fill(`  ${name}  `);
      const responsePromise = page.waitForResponse(
        (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Add item" }).click();
      const response = await responsePromise;
      checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
      await expect.soft(row).toHaveCount(1);
      await expect.soft(row).toHaveText(name);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
      // Items are ordered by id, so the item just added is the last row.
      await expect
        .soft
        .poll(async () =>
          page
            .getByTestId("items-list")
            .getByTestId("item")
            .evaluateAll((rows) => rows.map((r) => r.textContent).pop()),
        )
        .toBe(name);
    });

    await test.step("3. hover the new item", async () => {
      await row.hover();
      await expect.soft(row).toHaveAttribute("title", name);
    });

    await test.step("4. reload the Items page", async () => {
      await page.reload();
      await expect(page).toHaveURL(/\/items$/);
      await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${email}`);
      await expect.soft(page.getByLabel("New item")).toHaveValue("");
      await expect.soft(page.getByTestId("item-error")).toBeHidden();
      await expect.soft(row).toHaveCount(1);
      await expect.soft(row).toHaveText(name);
      await expect.soft(row).toHaveAttribute("title", name);
      await expectEveryTitleMatchesText(page);
      const stored = (await listItems(request)).filter((i) => i.name === name);
      expect(stored).toHaveLength(1);
    });
  });
});
