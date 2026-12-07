// Journey: sign in, add an item, and hover it to read its full name, before and after a reload.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage } from "../pages/items-page";
import { LoginPage } from "../pages/login-page";
import { appUrl, uniqueMarker } from "../pages/test-data";

test.use({ baseURL: appUrl, viewport: { width: 1280, height: 900 } });

test("sign in, add a long item and read its full name on hover before and after a reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME as string;
  const password = process.env.SKYRAMP_UI_PASSWORD as string;
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  const name = `Journey hover ${uniqueMarker()} `.padEnd(120, "n");
  let before = 0;
  let beforeIds: number[] = [];
  let beforeNames: string[] = [];
  let newId = 0;

  await test.step("1. sign in and land on /items", async () => {
    await login.open();
    const listLoaded = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "GET",
    );
    await login.signInAs(email, password);
    await expect(page).toHaveURL(/\/items$/);
    const listed = (await (await listLoaded).json()) as Array<{ id: number; name: string }>;
    beforeIds = listed.map((i) => i.id);
    beforeNames = listed.map((i) => i.name);
    before = beforeIds.length;
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. every existing item's hover text equals its visible name", async () => {
    await expect(items.items).toHaveCount(before);
    if (before > 0) await items.item(beforeNames[0]).hover();
    const rendered = await items.items.evaluateAll((lis) =>
      lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })),
    );
    const mismatched = rendered.filter((r) => r.title !== r.text);
    expect.soft(mismatched).toEqual([]);
  });

  await test.step("3. add a 120-character item: it is last, with the full name as text and hover text", async () => {
    expect(name).toHaveLength(120);
    const response = await items.add(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    newId = (await response.json()).id;
    const added = items.item(name);
    await expect.soft(added).toHaveText(name);
    await expect.soft(added).toHaveAttribute("title", name);
    // The order is what this checks: the new item is the last entry in the list.
    await expect.poll(() => items.listedNames()).toEqual(expect.arrayContaining([name]));
    expect.soft((await items.listedNames()).at(-1)).toBe(name);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("4. after a reload the item is still last with the full name as text and hover text", async () => {
    const loaded = await items.open();
    // Every item listed before, then the new one; items other tests add meanwhile are not counted.
    const kept = loaded.filter((i) => i.id === newId || beforeIds.includes(i.id));
    expect.soft(kept.map((i) => i.id)).toEqual([...beforeIds, newId]);
    expect.soft(loaded.filter((i) => i.name === name)).toHaveLength(1);
    await expect.soft(items.items).toHaveCount(loaded.length);
    const added = items.item(name);
    await added.hover();
    await expect.soft(added).toHaveText(name);
    await expect.soft(added).toHaveAttribute("title", name);
    // The order is what this checks: the new item is still the last entry in the list.
    expect.soft((await items.listedNames()).at(-1)).toBe(name);
    await expect.soft(page.getByTitle(name, { exact: true })).toBeVisible();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.nameInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    const rendered = await items.items.evaluateAll((lis) =>
      lis.map((li) => ({ title: li.getAttribute("title"), text: li.textContent })),
    );
    expect.soft(rendered.filter((r) => r.title !== r.text)).toEqual([]);
  });
});
