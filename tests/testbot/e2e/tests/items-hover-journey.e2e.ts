// Journey: sign in, add an item, and see its full name when hovering it.
// Each step's checks are soft, so a failed check lets the later steps still run.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, listItems, skyrampPage, uiCredentials, type ItemRow } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item, and see its full name when hovering it", async ({ page, request }) => {
  page = skyrampPage(page);
  const { username, password } = uiCredentials();
  const name = `Quarterly inventory reconciliation report for the north-east regional warehouse network ${Date.now()}`;
  const login = new LoginPage(page);
  const itemsPage = new ItemsPage(page);
  let before: ItemRow[] = [];
  let beforePairs: Array<[string, string | null]> = [];
  let created: ItemRow | undefined;

  await test.step("1. sign in at /login", async () => {
    await login.goto();
    await login.signInAs(username, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect.soft(itemsPage.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. every existing item's title equals its visible name, in id order", async () => {
    before = await listItems(request);
    await itemsPage.waitForAtLeast(before.length);
    beforePairs = (await itemsPage.textAndTitles()).slice(0, before.length);
    expect.soft(beforePairs).toEqual(before.map((r) => [r.name, r.name]));
  });

  await test.step("3. add the item through the form", async () => {
    const countBefore = await itemsPage.items.count();
    const posted = await itemsPage.add(`  ${name}  `);
    checkRequestPayload(posted.request().postDataJSON(), { name: `  ${name}  ` });
    expect.soft(posted.status()).toBe(201);
    created = (await posted.json()) as ItemRow;
    expect.soft(created.name).toBe(name);
    await expect.poll(() => itemsPage.items.count()).toBeGreaterThan(countBefore);
    const i = (await listItems(request)).findIndex((r) => r.id === created!.id);
    await expect.soft(itemsPage.items.nth(i)).toHaveText(name);
    await expect.soft(itemsPage.newItem).toHaveValue("");
    await expect.soft(itemsPage.error).toBeHidden();
  });

  await test.step("4. hover the item just added", async () => {
    const i = (await listItems(request)).findIndex((r) => r.id === created!.id);
    const li = itemsPage.items.nth(i);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
  });

  await test.step("5. reload /items: earlier items then the new one, each titled with its own text", async () => {
    await itemsPage.goto();
    const rows = await listItems(request);
    const i = rows.findIndex((r) => r.id === created!.id);
    expect(i).toBeGreaterThanOrEqual(before.length);
    await itemsPage.waitForAtLeast(i + 1);
    const after = (await itemsPage.textAndTitles()).slice(0, i + 1);
    expect.soft(after.slice(0, before.length)).toEqual(before.map((r) => [r.name, r.name]));
    expect.soft(after[i]).toEqual([name, name]);
    expect.soft(after.every(([text, title]) => title === text)).toBe(true);
    await expect.soft(itemsPage.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(itemsPage.error).toBeHidden();
    await expect.soft(itemsPage.newItem).toHaveValue("");
  });
});
