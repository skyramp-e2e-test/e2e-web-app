// Journey: sign in, add items and hover them to read their full names, before and after a reload.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, type ApiItem, credentials, listItemsViaApi, uniqueTag } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });
test.setTimeout(90000);

test("sign in, add items and hover them to read their full names", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const tag = uniqueTag();
  const gamma = `Hover Gamma ${tag}`;
  const head = `Hover Long ${tag} `;
  const longName = head + "y".repeat(300 - head.length);
  const special = `Tom & Jerry <b>"bold"</b> 'quote' ${tag}`;
  const items = new ItemsPage(page);
  let loaded: ApiItem[] = [];

  const add = async (typed: string, stored: string) => {
    await items.newItemInput.fill(typed);
    const posted = page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    const relisted = items.waitForItemsLoad();
    await items.addItem.click();
    const postResponse = await posted;
    checkRequestPayload(postResponse.request().postDataJSON(), { name: typed });
    expect.soft(postResponse.status()).toBe(201);
    const after = (await (await relisted).json()) as ApiItem[];
    expect.soft(after[after.length - 1]?.name).toBe(stored);
    await items.expectLastEntry(stored);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    return after;
  };

  await test.step("1. sign in at /login", async () => {
    loaded = await items.signInFromLogin();
    await expect(items.userStatus).toHaveText(`Signed in as ${credentials().username}`);
  });

  await test.step("2. hover each listed item", async () => {
    await items.expectListMatches(loaded);
    for (const item of loaded.slice(-5)) {
      await items.hoverAndExpectFullName(item.name);
    }
  });

  await test.step("3. add a padded name and hover it", async () => {
    await page.evaluate(() => ((window as unknown as { noReload: boolean }).noReload = true));
    const after = await add(`  ${gamma}  `, gamma);
    await items.expectListMatches(after);
    await items.hoverAndExpectFullName(gamma);
    expect.soft(await page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);
  });

  await test.step("4. add a 300-character name and a name with markup", async () => {
    await add(longName, longName);
    const after = await add(special, special);
    await items.expectListMatches(after);
    expect.soft(longName).toHaveLength(300);
    await items.hoverAndExpectFullName(longName);
    await items.hoverAndExpectFullName(special);
    await items.expectNoMarkupRendered();
  });

  await test.step("5. reload and hover the three added items", async () => {
    const reloaded = await items.reload();
    await items.expectListMatches(reloaded);
    const shownMine = (await items.entries()).filter((e) => e.text?.includes(tag));
    expect(shownMine).toEqual([
      { title: gamma, text: gamma },
      { title: longName, text: longName },
      { title: special, text: special },
    ]);
    for (const name of [gamma, longName, special]) {
      await items.hoverAndExpectFullName(name);
    }
    await expect(items.userStatus).toHaveText(`Signed in as ${credentials().username}`);
    await expect(items.error).toBeHidden();
    await expect(items.newItemInput).toHaveValue("");
    const api = await listItemsViaApi(request);
    expect(api.filter((i) => i.name.includes(tag)).map((i) => i.name)).toEqual([gamma, longName, special]);
  });
});
