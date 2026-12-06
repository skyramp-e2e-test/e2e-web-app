import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, runId, type StoredItem } from "../pages/items-page";

const username = process.env.SKYRAMP_UI_USERNAME as string;
const password = process.env.SKYRAMP_UI_PASSWORD as string;

test("sign in, add an item with a long name and see its full name on hover", async ({ page }) => {
  test.setTimeout(90_000);
  const items = new ItemsPage(page);
  const prefix = `Hover journey ${runId()} `;
  const longName = prefix + "long name segment ".repeat(20).slice(0, 300 - prefix.length);

  await test.step("1. sign in on /login and land on /items", async () => {
    await items.page.goto(`${baseUrl}/login`);
    await items.page.getByLabel("Email").fill(username);
    await items.page.getByLabel("Password").fill(password);
    const loaded = items.waitForItemsLoad();
    await items.page.getByRole("button", { name: "Sign in" }).click();
    await loaded;
    await expect(items.page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  let before: StoredItem[] = [];
  await test.step("2. every listed item shows its name and title, in stored order; hover one", async () => {
    // Reload, reading the GET /api/items answer the list is rendered from.
    before = await items.open();
    await expect.soft(items.items).toHaveCount(before.length);
    await items.expectListMatches(before).catch((e) => expect.soft(e, String(e)).toBeUndefined());
    const names = before.map((i) => i.name);
    const hoverName = names.find((n) => names.indexOf(n) === names.lastIndexOf(n)) as string;
    const hovered = items.item(hoverName);
    await hovered.hover();
    await expect.soft(hovered).toHaveAttribute("title", hoverName);
  });

  await test.step("3. add an item with a ~300-character name through the form", async () => {
    const { post, reload } = await items.addItem(longName);
    checkRequestPayload(post.request().postDataJSON(), { name: longName });
    expect.soft(post.status()).toBe(201);
    await expect.soft(items.item(longName)).toHaveText(longName);
    await expect.soft.poll(async () => (await items.itemTexts()).at(-1)).toBe(longName);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.items).toHaveCount(reload.length);
    expect.soft(reload.length).toBeGreaterThanOrEqual(before.length + 1);
    expect.soft(reload[reload.length - 1].name).toBe(longName);
  });

  await test.step("4. hover the new item: its title is the whole long name", async () => {
    const added = items.item(longName);
    await added.hover();
    await expect.soft(added).toHaveAttribute("title", longName);
    expect.soft((await added.getAttribute("title"))?.length).toBe(300);
  });

  await test.step("5. reload /items: still signed in, the new item is still last with its full title", async () => {
    const stored = await items.open();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    const entry = items.item(longName);
    await expect.soft(entry).toHaveCount(1);
    await entry.hover();
    await expect.soft(entry).toHaveAttribute("title", longName);
    await expect.soft(entry).toHaveText(longName);
    // Every stored item, in id order, with text and title equal to its name; the long-named one included.
    await items.expectListMatches(stored);
    expect(stored.map((i) => i.name)).toContain(longName);
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.itemError).toBeHidden();
  });
});
