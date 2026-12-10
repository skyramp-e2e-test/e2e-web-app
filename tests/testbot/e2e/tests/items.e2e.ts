// Browser tests of the items page (EWA-9 AC1, AC2), started from a Skyramp walk recording. Other test files may add
// items at the same time, so list checks look at the entries listed before plus what this test added, never the
// whole list's length. Items made here are named "Testbot ..." and removed by .skyramp/cleanup/remove-test-items.sh.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import type { Page, Response } from "@playwright/test";
import { uiBaseUrl, uiLogin } from "../support/app-env";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

const isItemsRead = (response: Response) =>
  new URL(response.url()).pathname === "/api/items" && response.request().method() === "GET";
const isItemCreate = (response: Response) =>
  new URL(response.url()).pathname === "/api/items" && response.request().method() === "POST";

const itemsList = (page: Page) => page.getByTestId("items-list");
const listedItems = (page: Page) => itemsList(page).getByTestId("item");
const newItemField = (page: Page) => page.getByLabel("New item");
const addItemButton = (page: Page) => page.getByRole("button", { name: "Add item" });
const itemError = (page: Page) => page.getByTestId("item-error");

/** Names the page lists once the read it is waiting on has been rendered. */
async function namesShownAfter(page: Page, read: Promise<Response>): Promise<string[]> {
  const names = ((await (await read).json()) as { name: string }[]).map((item) => item.name);
  await expect(listedItems(page)).toHaveText(names);
  return names;
}

/** Signs in through /login and returns the names /items lists after the redirect. */
async function signIn(page: Page): Promise<string[]> {
  const { username, password } = uiLogin();
  await page.goto(`${uiBaseUrl()}/login`);
  await page.getByLabel("Email").fill(username);
  await page.getByLabel("Password").fill(password);
  const firstRead = page.waitForResponse(isItemsRead);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`${uiBaseUrl()}/items`);
  await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  return namesShownAfter(page, firstRead);
}

/** Reloads /items and returns the names it lists. */
async function reloadItems(page: Page): Promise<string[]> {
  const read = page.waitForResponse(isItemsRead);
  await page.reload();
  return namesShownAfter(page, read);
}

/** Whether the page shows that a name is required: the item-error message, or the field's own validation. */
async function requiredMessageShown(page: Page): Promise<string> {
  if ((await itemError(page).isVisible()) && (await itemError(page).textContent()) === "name is required") {
    return "item-error: name is required";
  }
  if (await newItemField(page).evaluate((input: HTMLInputElement) => input.validity.valueMissing)) {
    return "field validation: value missing";
  }
  return "no message";
}

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(pageTimeout);
});

test("an added item is still listed by its name after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Testbot Reload check ${Date.now()}`;
  const before = await signIn(page);

  await newItemField(page).fill(name);
  const create = page.waitForResponse(isItemCreate);
  const reread = page.waitForResponse(isItemsRead);
  await addItemButton(page).click();
  checkRequestPayload((await create).request().postDataJSON(), { name });
  await reread;
  await expect(itemsList(page).getByText(name, { exact: true })).toHaveCount(1);

  const afterReload = await reloadItems(page);
  expect(afterReload.slice(0, before.length)).toEqual(before);
  expect(afterReload.slice(before.length).filter((shown) => shown === name)).toEqual([name]);
  await expect(itemsList(page).getByText(name, { exact: true })).toHaveText(name);
});

test("submitting the form with an empty name shows that the name is required and adds no entry", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const before = await signIn(page);

  await expect(newItemField(page)).toHaveValue("");
  await addItemButton(page).click();
  await expect.poll(() => requiredMessageShown(page)).not.toBe("no message");
  const blankShown = async () => (await listedItems(page).allTextContents()).slice(before.length).filter((t) => t === "");
  expect(await blankShown()).toEqual([]);

  const afterReload = await reloadItems(page);
  expect(afterReload.slice(0, before.length)).toEqual(before);
  expect(afterReload.slice(before.length).filter((shown) => shown.trim() === "")).toEqual([]);
});

test("journey: add an item and see it again after reloading", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Testbot Journey ${Date.now()}`;
  let before: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    before = await signIn(page);
  });

  await test.step("2. add an item through the New item field", async () => {
    await newItemField(page).fill(name);
    const create = page.waitForResponse(isItemCreate);
    const reread = page.waitForResponse(isItemsRead);
    await addItemButton(page).click();
    checkRequestPayload((await create).request().postDataJSON(), { name });
    const shown = await namesShownAfter(page, reread);
    expect.soft(shown.slice(0, before.length)).toEqual(before);
    expect.soft(shown.slice(before.length).filter((entry) => entry === name)).toEqual([name]);
    await expect.soft(newItemField(page)).toHaveValue("");
  });

  await test.step("3. reload /items and find the item again", async () => {
    const afterReload = await reloadItems(page);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${uiLogin().username}`);
    await expect.soft(itemError(page)).toBeHidden();
    expect.soft(afterReload.slice(0, before.length)).toEqual(before);
    expect(afterReload.slice(before.length).filter((entry) => entry === name)).toEqual([name]);
  });
});

test("journey: try to add an item without a name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  let before: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    before = await signIn(page);
  });

  await test.step("2. submit the form with New item left empty", async () => {
    await expect(newItemField(page)).toHaveValue("");
    await addItemButton(page).click();
    await expect.configure({ soft: true }).poll(() => requiredMessageShown(page)).not.toBe("no message");
    const shown = await listedItems(page).allTextContents();
    expect.soft(shown.slice(0, before.length)).toEqual(before);
    expect.soft(shown.slice(before.length).filter((entry) => entry === "")).toEqual([]);
  });

  await test.step("3. reload /items and check no blank entry was kept", async () => {
    const afterReload = await reloadItems(page);
    expect.soft(afterReload.slice(0, before.length)).toEqual(before);
    expect(afterReload.slice(before.length).filter((entry) => entry.trim() === "")).toEqual([]);
  });
});
