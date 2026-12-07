// Journey: sign in, add items, and see each one's full name when hovering it — before and after a reload.
import type { Response } from "@playwright/test";
import { test, expect } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, listItems, nameOfLength, uniqueSuffix } from "../support/items";
import type { Item } from "../support/items";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item and see its full name when hovering it", async ({ page, request }) => {
  const username = process.env.SKYRAMP_UI_USERNAME ?? "";
  const password = process.env.SKYRAMP_UI_PASSWORD ?? "";
  const u = uniqueSuffix();
  const hoverName = `Hover check ${u}`;
  const longName = nameOfLength(`Journey long ${u}`, 300);
  const markupName = `<b>Bold</b> & "quotes" ünïcødé ${u}`;
  const items = new ItemsPage(page);
  let onLoad: Item[] = [];

  await test.step("1. sign in and land on /items", async () => {
    await items.page.goto(`${baseUrl}/login`);
    await items.page.getByLabel("Email").fill(username);
    await items.page.getByLabel("Password").fill(password);
    const loaded = items.page.waitForResponse(
      (r: Response) => r.request().method() === "GET" && new URL(r.url()).pathname === "/api/items",
    );
    await items.page.getByRole("button", { name: "Sign in" }).click();
    onLoad = (await (await loaded).json()) as Item[];
    await expect.soft(items.page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. every listed row has its name as text and tooltip", async () => {
    // The GET /api/items the page itself made on load, so items other tests add cannot race the comparison.
    await expect.soft(items.rows).toHaveCount(onLoad.length);
    expect.soft(await items.rowTexts()).toEqual(onLoad.map((i) => i.name));
    expect.soft(await items.rowTitles()).toEqual(onLoad.map((i) => i.name));
  });

  await test.step("3. add a padded name: a trimmed new last row appears without reload", async () => {
    await items.page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true));
    await items.add(`  ${hoverName}  `);
    await expect.soft.poll(async () => (await items.rowTexts()).at(-1)).toBe(hoverName);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    expect.soft(await items.page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
  });

  await test.step("4. hover the new row: its tooltip is the trimmed name", async () => {
    await items.row(hoverName).hover();
    await expect.soft(items.row(hoverName)).toHaveAttribute("title", hoverName);
  });

  await test.step("5. add a 300-character name and hover it: the whole name is the tooltip", async () => {
    await items.add(longName);
    await expect.soft.poll(async () => (await items.rowTexts()).at(-1)).toBe(longName);
    await items.row(longName).hover();
    await expect.soft(items.row(longName)).toHaveAttribute("title", longName);
    expect.soft((await items.row(longName).getAttribute("title"))?.length).toBe(300);
  });

  await test.step("6. add a markup name and hover it: tooltip and text are literal", async () => {
    await items.add(markupName);
    await expect.soft.poll(async () => (await items.rowTexts()).at(-1)).toBe(markupName);
    await items.row(markupName).hover();
    await expect.soft(items.row(markupName)).toHaveAttribute("title", markupName);
    expect.soft(await items.row(markupName).textContent()).toBe(markupName);
    await expect.soft.poll(async () => (await items.rowElementCounts()).filter((n) => n > 0)).toEqual([]);
  });

  await test.step("7. reload: the added rows stay in order, each tooltip equal to its name", async () => {
    const loaded = await items.open();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    const texts = await items.rowTexts();
    expect.soft(texts.filter((t) => [hoverName, longName, markupName].includes(t))).toEqual([hoverName, longName, markupName]);
    await expect.soft.poll(async () => (await items.rowTexts()).at(-1)).toBe(markupName);
    await expect.soft.poll(async () => (await items.rowTitles()).at(-1)).toBe(markupName);
    await expect.soft(items.rows).toHaveCount(loaded.length);
    expect.soft(texts).toEqual(loaded.map((i) => i.name));
    expect.soft(await items.rowTitles()).toEqual(loaded.map((i) => i.name));
    await expect.soft.poll(async () => (await items.rowElementCounts()).filter((n) => n > 0)).toEqual([]);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    const stored = (await listItems(request)).filter((i) => [hoverName, longName, markupName].includes(i.name));
    expect.soft(stored.map((i) => i.name)).toEqual([hoverName, longName, markupName]);
  });
});
