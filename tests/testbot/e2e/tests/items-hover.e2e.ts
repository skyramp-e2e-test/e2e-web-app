// Journey: sign in, add an item, and hover items to read their full names.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, runTag, uiCredentials } from "../items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add a long-named item and read every item's full name on hover", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  const { username, password } = uiCredentials();
  const items = new ItemsPage(page);
  const name = `Hover journey ${runTag()} ${"x".repeat(200)}`;
  let countBefore = 0;

  await test.step("1. sign in at /login and land on /items", async () => {
    await items.signInAs(username, password);
    await expect(items.page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. every listed item's tooltip equals its name, in API order", async () => {
    await items.expectListMatchesApi();
    countBefore = await items.items.count();
    const stored = await items.storedItems();
    const names = stored.map((i) => i.name);
    // Hover each item whose name is unique in the list; titles of all items are checked by expectListMatchesApi.
    for (const itemName of names.filter((n) => names.indexOf(n) === names.lastIndexOf(n))) {
      const li = items.itemNamed(itemName);
      await li.hover();
      await expect.soft(li).toHaveAttribute("title", itemName);
    }
    await items.expectListMatchesApi();
  });

  await test.step("3. add a long-named item through the form", async () => {
    await items.newItem.fill(name);
    const responsePromise = items.page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    await expect.soft(items.items).toHaveCount(countBefore + 1);
    await items.expectLastRendered(name);
    await expect.soft(items.itemNamed(name)).toHaveText(name);
    await expect.soft(items.itemNamed(name)).toHaveAttribute("title", name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await items.expectListMatchesApi();
  });

  await test.step("4. hover the new item and find it by its full title", async () => {
    await items.itemNamed(name).hover();
    const byTitle = items.page.getByTitle(name, { exact: true });
    await expect.soft(byTitle).toHaveCount(1);
    await expect.soft(byTitle).toHaveText(name);
    await expect.soft(items.itemNamed(name)).toHaveAttribute("title", name);
    await items.expectLastRendered(name);
  });

  await test.step("5. after a reload the item is still last with its full name as text and tooltip", async () => {
    await items.page.reload();
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect(items.page.getByTitle(name, { exact: true })).toHaveCount(1);
    await items.expectLastRendered(name);
    await expect(items.itemNamed(name)).toHaveText(name);
    await expect(items.itemNamed(name)).toHaveAttribute("title", name);
    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();
    await items.expectListMatchesApi();
  });
});
