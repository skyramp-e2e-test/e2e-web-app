// Journey: sign in, add an item with a long name, hover it to read its full name, and find it again after a reload.
// Drafted from a Skyramp walk of the same flow.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, listItems, stamp } from "../support/items";

test("sign in, add an item with a long name, and hover it to read its full name", async ({ page, request }) => {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in through /login");
  }
  const name = `Quarterly report for the north-east regional sales team ${stamp()} - final reviewed version`;
  const items = new ItemsPage(page);

  await test.step("1. sign in on /login and land on /items", async () => {
    await items.page.goto(`${baseUrl}/login`);
    await items.page.getByLabel("Email").fill(email);
    await items.page.getByLabel("Password").fill(password);
    await items.page.getByRole("button", { name: "Sign in" }).click();
    await expect(items.page).toHaveURL(/\/items$/);
    await expect(items.userStatus()).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add an item with a long name", async () => {
    const posted = await items.addItem(name);
    expect.soft(posted.status()).toBe(201);
    checkRequestPayload(posted.request().postDataJSON(), { name });
    await expect.soft(items.entryNamed(name)).toHaveText(name);
    await expect.soft(items.newItemInput()).toHaveValue("");
  });

  await test.step("3. hover the new item and read its tooltip", async () => {
    await items.entryNamed(name).hover();
    await expect.soft(items.entryTitled(name)).toBeVisible();
    await expect.soft(items.entryNamed(name)).toHaveAttribute("title", name);
  });

  await test.step("4. reload /items and hover the item again", async () => {
    await items.open();
    await expect.soft(items.userStatus()).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.newItemInput()).toHaveValue("");
    const entry = items.entryTitled(name);
    await entry.hover();
    await expect.soft(entry).toBeVisible();
    await expect.soft(entry).toHaveText(name);
    const shown = await items.rendered();
    const apiNames = (await listItems(request)).slice(0, shown.length).map((i) => i.name);
    expect.soft(shown.map((e) => e.text)).toEqual(apiNames);
    expect.soft(shown.map((e) => e.title)).toEqual(apiNames);
    expect.soft(shown.every((e) => e.testid === "item")).toBe(true);
    await expect.soft(items.entryNamed(name)).toHaveAttribute("title", name);
  });
});
