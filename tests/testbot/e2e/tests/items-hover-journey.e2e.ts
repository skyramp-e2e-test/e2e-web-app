// Journey: sign in, add an item with a long name, and see its full name on hover, before and after a reload.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, uniqueName, type Item } from "../pages/items-page";

test("sign in, add an item with a long name, and see its full name on hover", async ({ page: rawPage }) => {
  test.setTimeout(90_000);
  const page = newSkyrampPlaywrightPage(rawPage);
  const items = new ItemsPage(page);
  const name = uniqueName("Journey hover", 200);
  expect(name).toHaveLength(200);
  let before: Item[] = [];

  await test.step("1. sign in on /login", async () => {
    const loaded = page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(process.env.SKYRAMP_UI_USERNAME ?? "");
    await page.getByLabel("Password").fill(process.env.SKYRAMP_UI_PASSWORD ?? "");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect(items.userStatus).toContainText("Signed in as test@example.com");
    before = (await (await loaded).json()) as Item[];
    await expect(items.items).toHaveCount(before.length);
  });

  let afterAdd: Item[] = [];
  await test.step("2. add an item with a 200-character name", async () => {
    await items.newItemInput.fill(name);
    const posted = page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    const reloaded = page.waitForResponse(
      (r) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
    await items.addItemButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    afterAdd = (await (await reloaded).json()) as Item[];

    await expect.soft(items.item(name)).toHaveCount(1);
    // The new item is the last in the list: the order is what this checks.
    await expect.configure({ soft: true }).poll(async () => (await items.textsAndTitles()).at(-1)?.text).toBe(name);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    // One more item than before: every earlier item is still listed, the new one exactly once, in id order.
    await expect.soft(items.items).toHaveText(afterAdd.map((i) => i.name));
    expect.soft(afterAdd.map((i) => i.id)).toEqual(expect.arrayContaining(before.map((i) => i.id)));
    expect.soft(afterAdd.filter((i) => i.name === name)).toHaveLength(1);
    expect.soft(afterAdd.map((i) => i.id)).toEqual([...afterAdd].map((i) => i.id).sort((a, b) => a - b));
  });

  await test.step("3. hover the new item and see its full name", async () => {
    const byTitle = page.getByTitle(name, { exact: true });
    await byTitle.hover();
    await expect.soft(byTitle).toHaveCount(1);
    await expect.soft(byTitle).toHaveText(name);
    await expect.soft(items.item(name)).toHaveAttribute("title", name);
    expect.soft(await items.item(name).getAttribute("title")).toHaveLength(200);
  });

  await test.step("4. reload and see the item, its title and every other title still in place", async () => {
    const reloadedItems = await items.open();
    await expect.soft(items.userStatus).toContainText("Signed in as test@example.com");
    const mine = reloadedItems.filter((i) => i.name === name);
    expect.soft(mine).toHaveLength(1);
    // Still the last of the items that existed when it was added (later ones may come from other tests).
    expect.soft(reloadedItems.filter((i) => i.id <= mine[0]?.id).at(-1)?.name).toBe(name);
    await expect.soft(items.items).toHaveText(reloadedItems.map((i) => i.name));
    await expect.soft(page.getByTitle(name, { exact: true })).toHaveCount(1);
    await expect.soft(items.item(name)).toHaveAttribute("title", name);
    await items.expectEveryTitleEqualsText();
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
