// Journey: sign in, add an item with a long name and see its full name on hover.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, StoredItem, appUrl } from "./support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item with a long name and see its full name on hover", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);
  const user = process.env.SKYRAMP_UI_USERNAME ?? "";
  const name = `Quarterly inventory report for the north warehouse and the loading dock ${Date.now()}`;
  const items = new ItemsPage(page);
  let listed: StoredItem[] = [];

  await test.step("1. sign in on /login", async () => {
    await page.goto(`${appUrl}/login`);
    await page.getByLabel("Email").fill(user);
    await page.getByLabel("Password").fill(process.env.SKYRAMP_UI_PASSWORD ?? "");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${appUrl}/items`);
    await expect(items.userStatus).toHaveText(`Signed in as ${user}`);
  });

  await test.step("2. add an item with a long name", async () => {
    const added = await items.add(name);
    listed = added.listed;
    checkRequestPayload(added.posted.request().postDataJSON(), { name });
    expect.soft(added.posted.status()).toBe(201);
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new item", async () => {
    await items.item(name).hover();
    await expect.soft(items.itemWithTitle(name)).toHaveCount(1);
    await expect.soft(items.item(name)).toHaveAttribute("title", name);
    const rendered = await items.rendered();
    expect.soft(rendered.map((r) => r.title)).toEqual(rendered.map((r) => r.text));
    expect.soft(rendered.map((r) => r.text)).toEqual(listed.map((i) => i.name));
  });

  await test.step("4. reload /items", async () => {
    const reloaded = await items.open();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${user}`);
    await expect.soft(items.items).toHaveCount(reloaded.length);
    const rendered = await items.rendered();
    expect.soft(rendered.map((r) => r.text)).toEqual(reloaded.map((i) => i.name));
    expect.soft(rendered.map((r) => r.title)).toEqual(reloaded.map((i) => i.name));
    const ours = reloaded.findIndex((i) => i.name === name);
    expect.soft(ours).toBeGreaterThanOrEqual(0);
    // Last of the items that existed when it was added: only items created after it may follow.
    expect.soft(reloaded.slice(0, ours).map((i) => i.name)).toEqual(listed.slice(0, -1).map((i) => i.name));
    await expect.soft(items.itemWithTitle(name)).toHaveText(name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });
});
