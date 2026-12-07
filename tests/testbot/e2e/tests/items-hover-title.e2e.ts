// Items page: each item shows its full name as a hover tooltip (title), and the list itself is unchanged.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import {
  ItemsPage,
  LoginPage,
  apiCreateItem,
  apiItems,
  credentials,
  expectRowTextsMatchApi,
  expectRowTitlesMatchApi,
  skyrampPage,
  uniqueSuffix,
} from "./items-page";

let items: ItemsPage;

test.beforeEach(async ({ page }) => {
  page = skyrampPage(page);
  page.setDefaultTimeout(15000);
  const { email, password } = credentials();
  const login = new LoginPage(page);
  await login.goto();
  await login.signInAs(email, password);
  items = new ItemsPage(page);
  await expect(page).toHaveURL(/\/items$/);
  await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
});

test("an item saved before the page loads has its full name as hover title", async ({ request }) => {
  const name = `Hover preexisting ${uniqueSuffix()}`;
  const created = await apiCreateItem(request, name);
  expect(created.name).toBe(name);

  await items.goto();
  const row = items.item(name);
  await expect(row).toHaveCount(1);
  await row.hover();
  await expect(row).toHaveAttribute("title", name);
  await expect(row).toHaveText(name);
  const saved = (await apiItems(request)).find((i) => i.id === created.id);
  expect(saved?.name).toBe(name);
  await expect(row).toHaveAttribute("title", saved!.name);
});

test("an item added through the form gets its hover title right after the save", async ({ request }) => {
  const name = `Hover added ${uniqueSuffix()}`;
  const response = await items.add(`  ${name}  `);
  checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
  expect(response.status()).toBe(201);
  const created = await response.json();
  expect(created.name).toBe(name);

  const row = items.item(name);
  await expect(row).toHaveCount(1);
  await row.hover();
  await expect(row).toHaveAttribute("title", name);
  await expect(items.newItem).toHaveValue("");
  await expect(items.error).toBeHidden();
  // It lands after every item saved before it (id order), without a reload.
  const api = await apiItems(request);
  const apiIndex = api.findIndex((i) => i.id === created.id);
  const rowTexts = await items.items.allTextContents();
  expect(rowTexts.indexOf(name)).toBe(apiIndex);
});

test("a 300-character name is shown whole in the hover title", async () => {
  const prefix = `Long-${uniqueSuffix()}-`;
  const name = prefix + "x".repeat(300 - prefix.length);
  expect(name).toHaveLength(300);
  const response = await items.add(name);
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect((await response.json()).name).toBe(name);

  const row = items.item(name);
  await expect(row).toHaveCount(1);
  await row.hover();
  await expect(row).toHaveAttribute("title", name);
  expect(await row.getAttribute("title")).toHaveLength(300);
});

test("a name with markup and quotes appears literally in the hover title", async () => {
  const name = `Tom & Jerry <b>"bold"</b> 'q' ${uniqueSuffix()}`;
  const response = await items.add(name);
  checkRequestPayload(response.request().postDataJSON(), { name });
  expect((await response.json()).name).toBe(name);

  const row = items.item(name);
  await expect(row).toHaveCount(1);
  await row.hover();
  await expect(row).toHaveAttribute("title", name);
  await expect(row).toHaveText(name);
  await expect(row.locator("*")).toHaveCount(0);
});

test("every item's hover title is its own name, in API id order", async ({ request }) => {
  const suffix = uniqueSuffix();
  const first = `Hover first ${suffix}`;
  const second = `Hover second ${suffix}`;
  for (const name of [first, second]) {
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect(items.item(name)).toHaveCount(1);
  }

  await expectRowTitlesMatchApi(items, request);
  await expect(items.item(first)).toHaveAttribute("title", first);
  await expect(items.item(second)).toHaveAttribute("title", second);
});

test("the list still shows one item row per saved item, its name as text, in API id order", async ({ request }) => {
  const name = `List text ${uniqueSuffix()}`;
  await apiCreateItem(request, name);
  await expectRowTextsMatchApi(items, request);
  await expect(items.item(name)).toHaveCount(1);
});
