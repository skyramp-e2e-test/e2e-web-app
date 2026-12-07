// Journey: sign in, add an item with a long name, and hover it to read the full name.
// The item it adds stays in the app (the app has no endpoint that deletes items).
import { test, expect } from "@playwright/test";
import { checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, baseUrl, listItems, uniqueSuffix } from "../pages/items-page";

test("sign in, add an item with a long name, and hover it to read the full name", async ({ page, request }) => {
  test.setTimeout(90000);
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);
  const email = process.env.SKYRAMP_UI_USERNAME as string;
  const password = process.env.SKYRAMP_UI_PASSWORD as string;
  expect(email, "SKYRAMP_UI_USERNAME is set").toBeTruthy();
  expect(password, "SKYRAMP_UI_PASSWORD is set").toBeTruthy();
  const longName =
    "Quarterly inventory reconciliation report for the north-east regional distribution warehouse, " +
    `including all pallets, returns and damaged stock awaiting write-off approval ${uniqueSuffix()}`;
  const items = new ItemsPage(page);
  const entry = items.item(longName);

  await test.step("1. sign in and land on Items", async () => {
    const login = new LoginPage(page);
    await login.goto();
    await login.signInAs(email, password);
    await page.waitForURL(`${baseUrl}/items`);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add an item with a long name", async () => {
    const body = await items.addItem(longName);
    checkRequestPayload(body, { name: longName });
    await expect(entry).toHaveCount(1);
    await expect.soft(items.itemError).toBeHidden();
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(entry).toHaveText(longName);
  });

  await test.step("3. hover the new entry and read its full name", async () => {
    await entry.hover();
    await expect.soft(entry).toHaveAttribute("title", longName);
    expect.soft((await entry.getAttribute("title"))?.length).toBe(longName.length);
  });

  await test.step("4. reload: the entry keeps its name and every entry its own title", async () => {
    await page.reload();
    await expect(entry).toHaveCount(1);
    await expect.soft(entry).toHaveText(longName);
    await expect.soft(entry).toHaveAttribute("title", longName);
    const entries = await items.items.evaluateAll((lis) =>
      lis.map((li) => ({ text: li.textContent, title: li.getAttribute("title") })),
    );
    const stored = await listItems(request);
    // Other tests may add items after the reload: the page shows exactly the start of GET /api/items.
    expect.soft(stored.length).toBeGreaterThanOrEqual(entries.length);
    expect.soft(entries).toEqual(stored.slice(0, entries.length).map((it) => ({ text: it.name, title: it.name })));
    const own = stored.findIndex((it) => it.name === longName);
    expect.soft(entries[own]).toEqual({ text: longName, title: longName });
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });
});
