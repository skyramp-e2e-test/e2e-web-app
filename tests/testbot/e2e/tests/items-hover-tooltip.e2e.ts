// Hover tooltips on the /items list: each item's title is its full stored name.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, appUrl, createItem } from "./support/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
});

test("every listed item has its own full name as title and as text, in API order", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = Date.now();
  const names = [`Hover alpha ${ts}`, `Hover beta ${ts}`, `Hover gamma ${ts}`];
  for (const name of names) await createItem(request, name);

  const items = new ItemsPage(page);
  const api = await items.open();
  await expect(items.items).toHaveCount(api.length);

  const rendered = await items.rendered();
  expect(rendered.map((r) => r.title)).toEqual(api.map((i) => i.name));
  expect(rendered.map((r) => r.text)).toEqual(api.map((i) => i.name));

  // The three seeded items are listed in the order they were created, each with its own title.
  const seeded = rendered.filter((r) => names.includes(r.text));
  expect(seeded).toEqual(names.map((name) => ({ text: name, title: name })));

  const beta = items.item(names[1]);
  await beta.hover();
  await expect(beta).toHaveAttribute("title", names[1]);
  await expect(items.item(names[0])).toHaveAttribute("title", names[0]);
  await expect(items.item(names[2])).toHaveAttribute("title", names[2]);
});

test("a 304-character name is given in full in the tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = Date.now();
  const name = "L".repeat(300) + "-END-" + ts;
  const stored = await createItem(request, name);
  expect(stored.name).toBe(name);

  const items = new ItemsPage(page);
  await items.open();
  const item = items.item(name);
  await expect(item).toHaveCount(1);
  await expect(item).toHaveAttribute("title", name);
  expect(await item.getAttribute("title")).toHaveLength(name.length);
  await expect(item).toHaveText(name);
});

test("a name with markup, quotes, ampersands or non-ASCII characters is shown literally in the tooltip", async ({ page, request }) => {
  page = newSkyrampPlaywrightPage(page);
  const ts = Date.now();
  const markup = `<b>Bold</b> & "quoted" 'single' <script>window.__x=1</script> ${ts}`;
  const unicode = `Café ☕ 日本語 🚀 ${ts}`;
  expect((await createItem(request, markup)).name).toBe(markup);
  expect((await createItem(request, unicode)).name).toBe(unicode);

  const items = new ItemsPage(page);
  await items.open();
  for (const name of [markup, unicode]) {
    const item = items.item(name);
    await expect(item).toHaveCount(1);
    await expect(item).toHaveAttribute("title", name);
    await expect(item).toHaveText(name);
    expect(await item.evaluate((li) => li.children.length)).toBe(0);
  }
  expect(await items.item(markup).innerHTML()).not.toContain("<b>");
  expect(await page.evaluate(() => (window as unknown as { __x?: unknown }).__x)).toBeUndefined();
});

test("an item added through the form gets its full-name tooltip at once and keeps it after a reload", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const name = `Quarterly inventory report for the north warehouse and the loading dock ${Date.now()}`;
  const items = new ItemsPage(page);

  await page.goto(`${appUrl}/login`);
  await page.getByLabel("Email").fill(process.env.SKYRAMP_UI_USERNAME ?? "");
  await page.getByLabel("Password").fill(process.env.SKYRAMP_UI_PASSWORD ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(items.userStatus).toHaveText(`Signed in as ${process.env.SKYRAMP_UI_USERNAME}`);

  const { posted, listed } = await items.add(name);
  checkRequestPayload(posted.request().postDataJSON(), { name });
  expect(posted.status()).toBe(201);

  // Without a reload: the new item is last, with the name as text and title.
  await expect(items.items).toHaveCount(listed.length);
  await expect(items.item(name)).toHaveText(name);
  await expect(items.item(name)).toHaveAttribute("title", name);
  // The list matches the API's, in id order, with the new item last.
  const rendered = await items.rendered();
  expect(rendered.map((r) => r.text)).toEqual(listed.map((i) => i.name));
  expect(rendered.map((r) => r.title)).toEqual(listed.map((i) => i.name));
  expect(listed[listed.length - 1].name).toBe(name);

  const reloaded = await items.open();
  await expect(items.items).toHaveCount(reloaded.length);
  const after = await items.rendered();
  expect(after.map((r) => r.text)).toEqual(reloaded.map((i) => i.name));
  expect(after.map((r) => r.title)).toEqual(reloaded.map((i) => i.name));
  await expect(items.itemWithTitle(name)).toHaveCount(1);
  await expect(items.itemWithTitle(name)).toHaveText(name);
});

test("a name entered with surrounding spaces gets the trimmed name as text and tooltip", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const padded = `Padded name ${Date.now()}`;
  const items = new ItemsPage(page);
  await items.open();

  const { posted } = await items.add(`   ${padded}   `);
  checkRequestPayload(posted.request().postDataJSON(), { name: `   ${padded}   ` });
  expect(posted.status()).toBe(201);

  const item = items.itemWithTitle(padded);
  await expect(item).toHaveCount(1);
  expect(await item.evaluate((li) => li.textContent)).toBe(padded);
  expect(await item.getAttribute("title")).toBe(padded);
});
