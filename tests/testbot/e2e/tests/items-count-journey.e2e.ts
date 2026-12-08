// Journey: sign in, see how many items there are, and add one.
// Drafted from a Skyramp walk of /login -> /items, then extended to check each step and the outcome.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, countText, uniqueName } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, see how many items there are, and add one", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const items = new ItemsPage(page);
  const name = uniqueName("journey-item");
  let n = 0;
  let startNames: string[] = [];

  await test.step("1. sign in on /login and land on /items", async () => {
    await items.page.goto(`${baseUrl}/login`);
    await items.page.getByLabel("Email").fill(username);
    await items.page.getByLabel("Password").fill(password);
    const loaded = items.nextItemsLoad();
    await items.page.getByRole("button", { name: "Sign in" }).click();
    await expect(items.page).toHaveURL(`${baseUrl}/items`);
    startNames = (await loaded).map((i) => i.name);
    n = startNames.length;
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. see the item count above the list", async () => {
    await expect.soft(items.count).toHaveText(countText(n));
    await expect.soft(items.rows).toHaveCount(n);
  });

  await test.step("3. a blank name is refused and the count stays", async () => {
    await items.nameInput.fill("   ");
    const posted = items.nextItemsPost();
    await items.addButton.click();
    expect.soft((await posted).status()).toBe(400);
    await expect.soft(items.error).toHaveText("name is required");
    await expect.soft(items.count).toHaveText(countText(n));
    await expect.soft(items.rows).toHaveCount(n);
  });

  await test.step("4. add a named item and the count goes up by one", async () => {
    await items.nameInput.fill(name);
    const posted = items.nextItemsPost();
    const reloaded = items.nextItemsLoad();
    await items.addButton.click();
    const post = await posted;
    checkRequestPayload(post.request().postDataJSON(), { name });
    expect.soft(post.status()).toBe(201);
    await reloaded;
    await expect.soft(items.count).toHaveText(countText(n + 1));
    await expect.soft(items.rows).toHaveCount(n + 1);
    await expect.soft(items.rows).toHaveText([...startNames, name]);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("5. after a reload the count and the new item are still there", async () => {
    const after = await items.reload();
    expect.soft(after.length).toBe(n + 1);
    expect.soft(after.some((i) => i.name.trim() === "")).toBe(false);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect(items.count).toHaveText(countText(n + 1));
    await expect(items.rows).toHaveCount(n + 1);
    await expect(items.rows).toHaveText([...startNames, name]);
    await expect(items.error).toBeHidden();
  });
});
