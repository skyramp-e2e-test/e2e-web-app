// Items page: each listed item carries its full name as its hover tooltip (the li's title attribute).
// Drafted with the Skyramp walk helper, then fitted to the items page object.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItemViaApi, listItemsViaApi, uniqueTag } from "../pages/items-page";

test.describe("items page tooltips", () => {
  test.setTimeout(60_000);

  test("every listed item's title is its full name, the same as its text", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag();
    const alpha = await createItemViaApi(request, `Alpha item ${tag}`);
    const beta = await createItemViaApi(request, `Beta item ${tag}`);
    expect(alpha.name).toBe(`Alpha item ${tag}`);
    expect(beta.name).toBe(`Beta item ${tag}`);

    const items = new ItemsPage(page);
    await items.signIn();

    for (const name of [alpha.name, beta.name]) {
      const li = items.item(name);
      await expect(li).toHaveCount(1);
      await expect(li).toHaveJSProperty("textContent", name);
      await expect(li).toHaveAttribute("title", name);
    }
    await items.item(beta.name).hover();
    await expect(page.getByTitle(beta.name, { exact: true })).toBeVisible();

    // Every li on the page: its title equals its text, and both equal the name GET /api/items returns for it,
    // in order. Retried, since other tests may add items between the two reads.
    await expect(async () => {
      const api = (await listItemsViaApi(request)).map((i) => i.name);
      await items.goto();
      await expect(items.item(beta.name)).toHaveCount(1);
      const listed = await items.listedItems();
      expect(listed.map((l) => l.title)).toEqual(api);
      expect(listed.map((l) => l.text)).toEqual(api);
    }).toPass({ timeout: 20_000 });
  });

  test("a 300-character name is given in full in the tooltip", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const prefix = `Long-name-${uniqueTag()}-`;
    const name = prefix + "x".repeat(300 - prefix.length);
    expect(name).toHaveLength(300);

    const items = new ItemsPage(page);
    await items.signIn();
    const response = await items.addItem(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(name);

    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveAttribute("title", name);
    expect(await li.getAttribute("title")).toHaveLength(300);
  });

  test("an item added through the form has its tooltip at once, without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Fresh item ${uniqueTag()}`;

    const items = new ItemsPage(page);
    await items.signIn();
    // A marker on the window survives only if the page is not reloaded.
    await page.evaluate(() => ((window as unknown as { noReload: boolean }).noReload = true));
    const response = await items.addItem(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    // Order is what this checks: the new item is the last one listed.
    const added = items.item(name);
    await expect(added).toHaveJSProperty("textContent", name);
    await expect(added).toHaveAttribute("title", name);
    expect((await items.listedItems()).at(-1)).toEqual(expect.objectContaining({ text: name, title: name }));
    await expect(items.newItemInput).toHaveValue("");
    await expect(items.error).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);
  });

  test("a name with markup and quotes is shown literally in the tooltip", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Tom & "Jerry"</b> ${uniqueTag()}`;
    const created = await createItemViaApi(request, name);
    expect(created.name).toBe(name);

    const items = new ItemsPage(page);
    await items.signIn();
    const li = items.item(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveAttribute("title", name);
    await expect(li).toHaveJSProperty("textContent", name);
    await expect(li).toHaveJSProperty("childElementCount", 0);
  });

  test("the tooltip holds the trimmed name the server stores", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const stored = `Padded name ${uniqueTag()}`;
    const submitted = `   ${stored}   `;

    const items = new ItemsPage(page);
    await items.signIn();
    const response = await items.addItem(submitted);
    checkRequestPayload(response.request().postDataJSON(), { name: submitted });
    expect(response.status()).toBe(201);
    expect((await response.json()).name).toBe(stored);

    const li = items.item(stored);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveJSProperty("textContent", stored);
    await expect(li).toHaveAttribute("title", stored);
  });

  test("the list still shows each item's name as text, in id order, with data-testid item", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const tag = uniqueTag();
    const made: string[] = [];
    for (const n of ["One", "Two", "Three"]) made.push((await createItemViaApi(request, `Order ${n} ${tag}`)).name);

    const items = new ItemsPage(page);
    await items.signIn();
    await expect(items.item(made[2])).toHaveCount(1);

    // The page and GET /api/items read at the same moment: same names, same order, same count, each li data-testid=item.
    // Retried, since other tests may add items between the two reads.
    await expect(async () => {
      const api = (await listItemsViaApi(request)).map((i) => i.name);
      await items.goto();
      await expect(items.item(made[2])).toHaveCount(1);
      const listed = await items.listedItems();
      expect(listed.map((l) => l.text)).toEqual(api);
      expect(listed.map((l) => l.testid)).toEqual(api.map(() => "item"));
      expect(await items.items.count()).toBe(api.length);
    }).toPass({ timeout: 20_000 });
  });
});
