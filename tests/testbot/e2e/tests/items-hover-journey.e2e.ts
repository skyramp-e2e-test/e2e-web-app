// Journey: sign in, add an item with a long name, and hover it to read the full name.
// The item it adds is removed by .skyramp/cleanup/delete-hover-test-items.sh: the app has no delete endpoint.
import { checkRequestPayload, expect, newSkyrampPlaywrightPage, test } from "@skyramp/skyramp";
import { Item, ItemsPage, uiUrl } from "../items-page";

const NAME = "Quarterly planning notes for the north-east regional sales team - draft three, revised after review";

function credential(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set to the test user's sign-in`);
  return value;
}

test("sign in, add an item with a long name, and hover it to read the full name", async ({ page }) => {
  test.setTimeout(60000);
  page = newSkyrampPlaywrightPage(page);
  page.setDefaultTimeout(15000);
  const items = new ItemsPage(page);
  const email = credential("SKYRAMP_UI_USERNAME");
  let before: [string, string | null][] = [];
  let created: Item | undefined;
  let listed: Item[] = [];

  await test.step("1. open / and click Login", async () => {
    await page.goto(`${uiUrl()}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  await test.step("2. sign in", async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(credential("SKYRAMP_UI_PASSWORD"));
    listed = await items.nextListLoad(() => page.getByRole("button", { name: "Sign in" }).click());
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("3. add the item through the form", async () => {
    before = await items.rowTexts();
    await items.newItemInput.fill(NAME);
    const post = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items");
    listed = await items.nextListLoad(() => items.addItemButton.click());
    const response = await post;
    checkRequestPayload(response.request().postDataJSON(), { name: NAME });
    expect(response.status()).toBe(201);
    created = (await response.json()) as Item;

    const after = await items.rowTexts();
    expect.soft(after.slice(0, before.length), "earlier rows are unchanged").toEqual(before);
    expect.soft(after.slice(before.length).filter(([text]) => text === NAME), "one new row").toEqual([[NAME, NAME]]);
    await expect.soft(items.rowNamed(NAME)).toHaveText(NAME);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("4. hover the new item", async () => {
    const row = items.rowNamed(NAME);
    await row.hover();
    await expect.soft(row).toHaveAttribute("title", NAME);
  });

  await test.step("5. reload /items", async () => {
    listed = await items.nextListLoad(() => page.reload());
    const row = items.rowNamed(NAME);
    await expect.soft(row).toHaveText(NAME);
    await expect.soft(row).toHaveAttribute("title", NAME);
    const after = await items.rowTexts();
    expect.soft(after.slice(0, before.length), "earlier rows are still unchanged after reload").toEqual(before);
    expect.soft(after.slice(before.length).filter(([text]) => text === NAME), "the new row is kept once").toEqual([[NAME, NAME]]);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });
});
