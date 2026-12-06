// Items page: each item shows its full name as its hover tooltip (title).
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, createItem, runId } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("every item listed on load carries its full stored name as its title", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const run = runId();
  const alpha = `Hover alpha ${run}`;
  const beta = `Hover beta ${run}`;
  await createItem(request, alpha);
  await createItem(request, beta);

  const items = new ItemsPage(page);
  await items.goto();

  for (const name of [alpha, beta]) {
    await test.step(`hover "${name}"`, async () => {
      const li = items.itemByText(name);
      await expect(li).toHaveCount(1);
      await li.hover();
      await expect.soft(li).toHaveAttribute("title", name);
    });
  }

  await test.step("titles follow GET /api/items, in order, one per item", async () => {
    const stored: { name: string }[] = await (await request.get(`${baseUrl}/api/items`)).json();
    const storedNames = stored.map((i) => i.name).filter((n) => n === alpha || n === beta);
    expect(storedNames).toEqual([alpha, beta]);
    await expect
      .poll(async () => (await items.titlesAndTexts()).map((i) => i.title).filter((t) => t === alpha || t === beta))
      .toEqual([alpha, beta]);
  });

  await test.step("every listed item's title equals its own text", async () => {
    const listed = await items.titlesAndTexts();
    expect(listed.length).toBeGreaterThanOrEqual(2);
    expect(listed.filter((i) => i.title !== i.text)).toEqual([]);
  });
});

test("a 300-character item name is shown in full on hover", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const prefix = `Hover long ${runId()} `;
  const name = prefix + "x".repeat(300 - prefix.length);
  expect(name).toHaveLength(300);
  const stored = await createItem(request, name);
  expect(stored.name).toBe(name);

  const items = new ItemsPage(page);
  await items.goto();
  const li = items.itemByText(name);
  await expect(li).toHaveCount(1);
  await li.hover();
  await expect(li).toHaveAttribute("title", name);
  expect(await li.getAttribute("title")).toHaveLength(300);
});

test("an item added through the form gets its trimmed name as title without a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Hover added ${runId()}`;
  const items = new ItemsPage(page);
  await items.goto();
  await expect(items.userStatus).not.toHaveText("");

  // A marker on the window survives only if the page is not reloaded.
  await page.evaluate(() => ((window as unknown as { noReload: boolean }).noReload = true));
  let loads = 0;
  page.on("load", () => loads++);

  await items.newItemInput.fill(`  ${name}  `);
  const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
  await items.addItemButton.click();
  const response = await responsePromise;
  checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
  expect(response.status()).toBe(201);

  const li = items.itemByText(name);
  await expect(li).toHaveCount(1);
  await li.hover();
  await expect(li).toHaveAttribute("title", name);
  await expect(items.newItemInput).toHaveValue("");
  await expect(items.itemError).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { noReload?: boolean }).noReload)).toBe(true);
  expect(loads).toBe(0);
});

test("a name with markup and quote characters appears literally in the title", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `<b>Bold</b> "quoted" & 'single' ${runId()}`;
  await createItem(request, name);

  const items = new ItemsPage(page);
  await items.goto();
  const li = items.itemByText(name);
  await expect(li).toHaveCount(1);
  await li.hover();
  await expect(li).toHaveAttribute("title", name);
  await expect(li).toHaveText(name, { useInnerText: false });
  expect(await li.evaluate((el) => el.textContent)).toBe(name);
  expect(await li.evaluate((el) => el.childElementCount)).toBe(0);
  // No markup is created anywhere in the list: no listed item has element children.
  expect(await items.list.evaluate((el) => el.childElementCount)).toBe(await items.items.count());
  expect((await items.items.evaluateAll((lis) => lis.map((l) => l.childElementCount))).filter((n) => n > 0)).toEqual([]);
});
