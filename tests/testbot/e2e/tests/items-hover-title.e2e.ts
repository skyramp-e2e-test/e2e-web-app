// Items page: each list entry carries its full name as a hover tooltip (title attribute).
// Drafted with the Skyramp walk helper, then fitted to the ItemsPage page object.
// The app has no endpoint that deletes items, so the uniquely named items these tests create stay in the app.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, listItems, uniqueId } from "../support/items-page";

test.describe("Items page hover tooltip", () => {
  test.beforeEach(({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("every item loaded on /items has a title equal to its stored name, in id order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const uid = uniqueId();
    const alpha = await createItem(request, `Alpha ${uid}`);
    const beta = await createItem(request, `Beta ${uid}`);

    const itemsPage = new ItemsPage(page);
    await test.step("open /items", async () => {
      await itemsPage.goto();
      await expect(itemsPage.item(`Alpha ${uid}`)).toBeVisible();
      await expect(itemsPage.item(`Beta ${uid}`)).toBeVisible();
    });

    await test.step("each li title equals its text and the API names in order", async () => {
      const stored = await listItems(request);
      const storedNames = stored.map((i) => i.name);
      const shown = await itemsPage.readItems();
      // The list was loaded before this GET: it is a prefix of what the API returns now.
      expect(shown.map((i) => i.text)).toEqual(storedNames.slice(0, shown.length));
      expect(shown.map((i) => i.title)).toEqual(storedNames.slice(0, shown.length));
      const alphaIndex = storedNames.indexOf(`Alpha ${uid}`);
      const betaIndex = storedNames.indexOf(`Beta ${uid}`);
      expect(stored[alphaIndex].id).toBe(alpha.id);
      expect(stored[betaIndex].id).toBe(beta.id);
      expect(alphaIndex).toBeLessThan(betaIndex);
      expect(shown[alphaIndex]).toEqual({ text: `Alpha ${uid}`, title: `Alpha ${uid}` });
      expect(shown[betaIndex]).toEqual({ text: `Beta ${uid}`, title: `Beta ${uid}` });
    });

    await test.step("hover the Alpha item", async () => {
      const alphaItem = itemsPage.item(`Alpha ${uid}`);
      await alphaItem.hover();
      await expect(alphaItem).toHaveAttribute("title", `Alpha ${uid}`);
      await expect(alphaItem).toHaveAttribute("data-testid", "item");
      await expect(itemsPage.item(`Beta ${uid}`)).toHaveAttribute("title", `Beta ${uid}`);
    });
  });

  test("an item added through the form gets its title without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Hover ${uniqueId()}`;
    const itemsPage = new ItemsPage(page);
    await itemsPage.goto();
    const before = await itemsPage.readItems();
    // A reload would drop this marker.
    await page.evaluate(() => ((window as unknown as { noReload: boolean }).noReload = true));

    const response = await itemsPage.addItem(name);
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    const added = itemsPage.item(name);
    await expect(added).toHaveCount(1);
    await expect(added).toHaveText(name);
    await expect(added).toHaveAttribute("title", name);
    await expect(itemsPage.itemError).toBeHidden();
    await expect(itemsPage.newItemInput).toHaveValue("");
    expect(await page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);

    const after = await itemsPage.readItems();
    // The items listed before keep their place, text and title; the new one comes after them.
    expect(after.slice(0, before.length)).toEqual(before);
    for (const item of after) expect(item.title).toBe(item.text);
    expect(after.findIndex((i) => i.text === name)).toBeGreaterThanOrEqual(before.length);
  });

  test("long names and names with special characters are carried unaltered in the title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const uid = uniqueId();
    const longName = `L${uid}`.padEnd(300, "x");
    const specialName = `Tom & "Jerry" <b>bold</b> 'x' ${uid}`;
    const longStored = await createItem(request, longName);
    const specialStored = await createItem(request, specialName);
    expect(longStored.name).toBe(longName);
    expect(longStored.name).toHaveLength(300);
    expect(specialStored.name).toBe(specialName);

    const itemsPage = new ItemsPage(page);
    await itemsPage.goto();

    const longItem = itemsPage.item(longName);
    await expect(longItem).toHaveCount(1);
    await expect(longItem).toHaveAttribute("title", longName);
    expect(await longItem.textContent()).toBe(longName);
    expect(await longItem.evaluate((el) => el.childElementCount)).toBe(0);

    const specialItem = itemsPage.item(specialName);
    await expect(specialItem).toHaveCount(1);
    await expect(specialItem).toHaveAttribute("title", specialName);
    expect(await specialItem.textContent()).toBe(specialName);
    expect(await specialItem.evaluate((el) => el.childElementCount)).toBe(0);
    // A <b>bold</b> element would be its own node with the exact text "bold".
    await expect(itemsPage.list.getByText("bold", { exact: true })).toHaveCount(0);
  });

  test("the title shows the name trimmed as the server stored it", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const trimmed = `Padded ${uniqueId()}`;
    const itemsPage = new ItemsPage(page);
    await itemsPage.goto();

    const response = await itemsPage.addItem(`  ${trimmed}  `);
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${trimmed}  ` });
    expect(response.status()).toBe(201);

    const added = itemsPage.item(trimmed);
    await expect(added).toHaveCount(1);
    await expect(added).toHaveAttribute("title", trimmed);
    expect(await added.textContent()).toBe(trimmed);
  });
});
