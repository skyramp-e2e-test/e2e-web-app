// User journey: sign in, see how many items there are, add one and see the count go up, then reload.
// Drafted from a Skyramp walk of /login -> /items -> Add item, then fitted to the ItemsPage page object.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl, formatCount, requiredEnv, uniqueName, type Item } from "../items-page";

test("signed-in user sees the item count go up after adding an item", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const username = requiredEnv("SKYRAMP_UI_USERNAME");
  const password = requiredEnv("SKYRAMP_UI_PASSWORD");
  const items = new ItemsPage(page);
  const name = uniqueName("journey-item");
  let before: Item[] = [];

  await test.step("1. sign in", async () => {
    await page.goto(`${appUrl()}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    const loaded = items.nextItemsLoad();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    before = (await (await loaded).json()) as Item[];
  });
  const n = before.length;

  await test.step("2. read the item count above the list", async () => {
    await expect.soft(items.count).toHaveText(formatCount(n));
    await expect.soft(items.items).toHaveText(before.map((i) => i.name));
  });

  await test.step("3. add an item", async () => {
    const { post, reloaded } = await items.add(name);
    checkRequestPayload(post.request().postDataJSON(), { name });
    expect(post.status()).toBe(201);
    await reloaded;
    await expect.soft(items.items).toHaveText([...before.map((i) => i.name), name]);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.count).toHaveText(formatCount(n + 1));
  });

  await test.step("4. reload the page", async () => {
    const after = await items.reload();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.count).toHaveText(formatCount(n + 1));
    await expect.soft(items.items).toHaveCount(n + 1);
    await expect.soft(items.items).toHaveText(after.map((i) => i.name));
    await expect.soft(items.items).toHaveText([...before.map((i) => i.name), name]);
    await expect.soft(items.error).toBeHidden();
  });
});
