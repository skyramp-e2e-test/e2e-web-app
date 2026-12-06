// Journey: sign in, add an item and hover it to read its full name, then reload and read it again.
// Drafted with the Skyramp walk helper. The items API has no delete endpoint, so the item stays in the app.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, uiCredentials, uniqueSuffix, type StoredItem } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add a long-named item and hover it to read its full name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const { email, password } = uiCredentials();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const prefix = `Long hover item ${uniqueSuffix()} `;
  const name = prefix + "y".repeat(300 - prefix.length);
  let before = 0;
  let position = -1;

  await test.step("1. sign in on /login and land on /items", async () => {
    await login.goto();
    await login.signInAs(email, password);
    await expect.soft(page).toHaveURL(/\/items$/);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. every listed item's title equals its visible name; hover one", async () => {
    await expect(items.list).toBeVisible();
    const shown = await items.titlesAndTexts();
    before = shown.length;
    expect.soft(shown.map((s) => s.title)).toEqual(shown.map((s) => s.text));
    if (before > 0) {
      const listed = items.item(shown[0].text ?? "");
      await listed.hover();
      await expect.soft(listed).toHaveAttribute("title", shown[0].text ?? "");
    }
  });

  await test.step("3. add a 300-character name and hover the new item", async () => {
    expect(name).toHaveLength(300);
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect.soft(response.status()).toBe(201);
    const created = (await response.json()) as StoredItem;
    // Its place in id order; other tests may add items alongside, so it is at least after the earlier items.
    position = (await items.storedItems()).findIndex((i) => i.id === created.id);
    expect.soft(position).toBeGreaterThanOrEqual(before);
    const li = items.item(name);
    await expect.soft(li).toHaveCount(1);
    await expect.soft.poll(async () => (await items.titlesAndTexts())[position]?.text).toBe(name);
    await expect.soft(items.newItem).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
  });

  await test.step("4. reload /items: the item is still listed with its full 300-character title", async () => {
    await items.goto();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    const li = items.item(name);
    await li.hover();
    // Other tests may add items too: the list holds every stored item in id order, this one among them.
    const shown = await items.titlesAndTexts();
    const stored = await page.evaluate(async () => (await (await fetch("/api/items")).json()) as StoredItem[]);
    expect.soft(shown.length).toBeGreaterThanOrEqual(before + 1);
    expect.soft(shown.map((s) => s.title)).toEqual(shown.map((s) => s.text));
    expect.soft(shown.map((s) => s.title)).toEqual(stored.slice(0, shown.length).map((s) => s.name));
    expect.soft(shown[position]?.text).toBe(name);
    await expect.soft(items.error).toBeHidden();
    expect.soft(await li.getAttribute("title")).toHaveLength(300);
    expect.soft(shown[position]?.title).toBe(name);
    await expect.soft(li).toHaveAttribute("title", name);
  });
});
