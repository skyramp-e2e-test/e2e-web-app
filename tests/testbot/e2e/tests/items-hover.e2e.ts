// Each item on /items shows its full name on hover (its list entry's title), while the
// entry's visible text stays the name and the list keeps one entry per item in id order.
// Drafted from Skyramp walks of /items, then extended.
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, type ApiItem, createItemViaApi, listItemsViaApi, uniqueTag } from "../support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });
test.setTimeout(60000);

test("items stored before /items loads each show their own full name on hover", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const tag = uniqueTag();
  const alpha = await createItemViaApi(request, `Hover Alpha ${tag}`);
  const beta = await createItemViaApi(request, `Hover Beta ${tag}`);
  const items = new ItemsPage(page);

  const loaded = await items.signInFromLogin();

  // The list matches the items the page was given, one entry per item in id order, title and text the name.
  const ids = loaded.map((i) => i.id);
  expect(ids).toEqual([...ids].sort((a, b) => a - b));
  await items.expectListMatches(loaded);

  // Both created items are listed, in creation order, as GET /api/items returns them.
  const api = await listItemsViaApi(request);
  const apiMine = api.filter((i) => i.name.includes(tag)).map((i) => ({ id: i.id, name: i.name }));
  expect(apiMine).toEqual([
    { id: alpha.id, name: alpha.name },
    { id: beta.id, name: beta.name },
  ]);
  const shownMine = (await items.entries()).filter((e) => e.text?.includes(tag));
  expect(shownMine).toEqual([
    { title: alpha.name, text: alpha.name },
    { title: beta.name, text: beta.name },
  ]);

  await items.hoverAndExpectFullName(alpha.name);
  await items.hoverAndExpectFullName(beta.name);
});

test("an item added through the form shows its trimmed full name on hover without a reload", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const tag = uniqueTag();
  const earlier = await createItemViaApi(request, `Hover Earlier ${tag}`);
  const name = `Hover Gamma ${tag}`;
  const items = new ItemsPage(page);
  const loaded = await items.signInFromLogin();
  await items.expectListMatches(loaded);

  // A flag on window survives only if the page is not reloaded.
  await page.evaluate(() => ((window as unknown as { noReload: boolean }).noReload = true));
  await items.newItemInput.fill(`  ${name}  `);
  const posted = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
  );
  const reloaded = items.waitForItemsLoad();
  await items.addItem.click();
  const postResponse = await posted;
  checkRequestPayload(postResponse.request().postDataJSON(), { name: `  ${name}  ` });
  expect(postResponse.status()).toBe(201);
  const after = (await (await reloaded).json()) as ApiItem[];

  // The list grew by one, ending with the new item, trimmed as stored.
  await expect(items.items).toHaveCount(after.length);
  expect(after.length).toBeGreaterThan(loaded.length);
  expect(after[after.length - 1].name).toBe(name);
  await items.expectListMatches(after);
  await items.expectLastEntry(name);
  await items.hoverAndExpectFullName(name);

  // The stored name is the trimmed one and is the last item GET /api/items returns among this test's items.
  const api = await listItemsViaApi(request);
  const mine = api.filter((i) => i.name.includes(tag)).map((i) => i.name);
  expect(mine).toEqual([earlier.name, name]);

  // No reload, input cleared, no error, earlier item keeps its own title.
  expect(await page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.error).toBeHidden();
  await items.hoverAndExpectFullName(earlier.name);
});

test("long names and names with markup show verbatim on hover, before and after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const tag = uniqueTag();
  const head = `Hover Long ${tag} `;
  const longName = head + "x".repeat(300 - head.length);
  const special = `Tom & Jerry <b>"bold"</b> 'quote' ${tag}`;
  expect(longName).toHaveLength(300);
  const items = new ItemsPage(page);
  await items.signInFromLogin();

  for (const name of [longName, special]) {
    await items.newItemInput.fill(name);
    const posted = page.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    await items.addItem.click();
    const postResponse = await posted;
    checkRequestPayload(postResponse.request().postDataJSON(), { name });
    expect(postResponse.status()).toBe(201);
    await expect(items.itemTitled(name)).toBeVisible();
    await expect(items.error).toBeHidden();
  }

  const checkVerbatim = async () => {
    const long = items.itemTitled(longName);
    await expect(long).toHaveCount(1);
    expect(await long.evaluate((li) => li.getAttribute("title")?.length)).toBe(300);
    await items.hoverAndExpectFullName(longName);
    await items.hoverAndExpectFullName(special);
    // The markup is text, not rendered: no entry in the list holds an element.
    await items.expectNoMarkupRendered();
    const mine = (await items.entries()).filter((e) => e.text?.includes(tag));
    expect(mine).toEqual([
      { title: longName, text: longName },
      { title: special, text: special },
    ]);
  };

  await test.step("after adding", checkVerbatim);
  await test.step("after a reload", async () => {
    const loaded = await items.reload();
    await items.expectListMatches(loaded);
    await checkVerbatim();
  });
});
