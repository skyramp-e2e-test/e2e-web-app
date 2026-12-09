// Journey: sign in, see how many items there are, add one and see the count go up.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, countText, uiLogin, uniqueItemName, type Item } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user sees the item count, adds an item and sees the count go up", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const { email, password } = uiLogin();
  const name = uniqueItemName();
  let before: Item[] = [];
  let after: Item[] = [];

  await test.step("1. sign in on /login", async () => {
    await login.goto();
    const loaded = items.nextItemsLoad();
    await login.signInAs(email, password);
    before = await loaded;
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. see the count and the list on /items", async () => {
    await expect.soft(items.count()).toHaveText(countText(before.length));
    await expect.soft(items.items()).toHaveCount(before.length);
    await items.expectListed(before).catch((e) => expect.soft(e, "items listed in id order").toBeUndefined());
  });

  await test.step("3. a spaces-only name is refused and the count stays", async () => {
    const { status, sent } = await items.submit("   ");
    checkRequestPayload(sent, { name: "   " });
    expect.soft(status).toBe(400);
    await expect.soft(items.error()).toHaveText("name is required");
    await expect.soft(items.count()).toHaveText(countText(before.length));
    await expect.soft(items.items()).toHaveCount(before.length);
  });

  await test.step("4. add a new item and see the count go up", async () => {
    const reloaded = items.nextItemsLoad();
    const { status, sent } = await items.submit(name);
    checkRequestPayload(sent, { name });
    expect(status).toBe(201);
    after = await reloaded;
    // Other tests may add to the shared list meanwhile: N+1 counts this item, the rest is what the server added since.
    expect.soft(after.filter((i) => i.name === name)).toHaveLength(1);
    expect.soft(after.length).toBeGreaterThanOrEqual(before.length + 1);
    await expect.soft(items.error()).toBeHidden();
    await expect.soft(items.nameInput()).toHaveValue("");
    await expect.soft(items.count()).toHaveText(countText(after.length));
    await expect.soft(items.items()).toHaveCount(after.length);
    await expect.soft(items.item(name)).toHaveCount(1);
  });

  await test.step("5. reload and see the same count and the new item", async () => {
    const reloaded = await items.reload();
    expect.soft(reloaded.filter((i) => i.name === name)).toHaveLength(1);
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.count()).toHaveText(countText(reloaded.length));
    await expect.soft(items.items()).toHaveCount(reloaded.length);
    await expect.soft(items.item(name)).toHaveCount(1);
    await items.expectListed(reloaded);
    await expect(items.nameInput()).toHaveValue("");
    await expect(items.error()).toBeHidden();
  });
});
