// Items page: each item row carries its full name as its hover text (title attribute),
// and the list and the add form otherwise behave as before.
import { checkRequestPayload, expect, newSkyrampPlaywrightPage, test } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, appUrl, createItem, listItems, uiLogin } from "../support/items-pages";

// Items have no delete endpoint: each name carries a run-unique stamp so tests find only their own rows.
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

test.use({ viewport: { width: 1280, height: 900 } });

test.describe("Items page hover text", () => {
  test("every row on page open shows its full name as title and text, in API order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const ts = stamp();
    const seeded = [`Probe existing A ${ts}`, `Probe existing B ${ts}`];
    for (const name of seeded) {
      const res = await createItem(request, name);
      expect(res.status()).toBe(201);
    }

    await items.open();
    for (const name of seeded) {
      const row = items.row(name);
      await expect(row).toHaveCount(1);
      await row.hover();
      await expect(row).toHaveAttribute("title", name);
    }

    // Other tests may add items meanwhile: reload and re-read the API until both reads describe the same list.
    await expect(async () => {
      await items.open();
      await expect(items.row(seeded[1])).toHaveCount(1);
      const api = await listItems(request);
      const rows = await items.rowsTextAndTitle();
      expect(rows.length).toBe(api.length);
      expect(rows.map((r) => r.title)).toEqual(api.map((i) => i.name));
      expect(rows.map((r) => r.text)).toEqual(api.map((i) => i.name));
    }).toPass({ timeout: 20_000 });
  });

  test("an item added through the form shows its full name on hover before and after reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = uiLogin();
    const items = new ItemsPage(page);
    const prefix = `Probe added ${stamp()} `;
    const name = prefix + "a".repeat(110 - prefix.length);
    expect(name.length).toBe(110);

    await page.goto(`${appUrl}/login`);
    const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await new LoginPage(page).signInAs(username, password);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await listLoaded;
    const before = await items.rows.count();

    await items.newItem.fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    await expect.poll(() => items.rows.count()).toBeGreaterThan(before);
    const row = items.row(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    expect(await row.evaluate((e) => e.textContent)).toBe(name);
    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();

    await page.reload();
    const reloaded = items.row(name);
    await expect(reloaded).toHaveCount(1);
    await reloaded.hover();
    await expect(reloaded).toHaveAttribute("title", name);
  });

  test("a 425-character name is shown on hover in full", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    // "Probe long " + a 13-digit timestamp + " " is 25 characters.
    const name = `Probe long ${Date.now()} ` + "x".repeat(400);
    expect(name.length).toBe(425);
    expect((await createItem(request, name)).status()).toBe(201);

    await items.open();
    const row = items.row(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    expect((await row.getAttribute("title"))?.length).toBe(425);
  });

  test("a name with markup and non-ASCII characters is shown on hover literally", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `<b>Probe & "html" 'quoted' ${stamp()}</b> é 日本`;
    expect((await createItem(request, name)).status()).toBe(201);

    await items.open();
    const row = items.row(name);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", name);
    expect(await row.evaluate((e) => e.textContent)).toBe(name);
    expect(await row.evaluate((e) => e.childElementCount)).toBe(0);
  });

  test("a name saved with surrounding spaces shows on hover trimmed, as stored", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const trimmed = `Probe padded ${stamp()}`;
    const res = await createItem(request, `   ${trimmed}   `);
    expect(res.status()).toBe(201);
    expect((await res.json()).name).toBe(trimmed);

    await items.open();
    const row = items.row(trimmed);
    await expect(row).toHaveCount(1);
    await row.hover();
    await expect(row).toHaveAttribute("title", trimmed);
    expect(await row.evaluate((e) => e.textContent)).toBe(trimmed);
  });
});
