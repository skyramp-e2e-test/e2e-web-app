// Journey: sign in, add an item with a long name, and hover it to read its full name.
// Drafted with the Skyramp walk helper, then extended by hand (the walk records no hover).
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, uniqueSuffix } from "../items-page";

test("sign in, add an item with a long name, and hover it to read its full name", async ({ page }) => {
  test.setTimeout(60_000);
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  const name = `Hover journey item ${uniqueSuffix()} with a long descriptive name that keeps going and going past the width`;
  const items = new ItemsPage(page);
  const p = items.page;
  let newId = 0;

  await test.step("1. sign in on /login", async () => {
    await p.goto(`${baseUrl}/login`);
    await p.getByLabel("Email").fill(username);
    await p.getByLabel("Password").fill(password);
    await p.getByRole("button", { name: "Sign in" }).click();
    await expect(p).toHaveURL(`${baseUrl}/items`);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. add an item with a long name", async () => {
    await items.newItemInput.fill(name);
    const posted = p.waitForResponse(
      (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/items",
    );
    await items.addItemButton.click();
    const response = await posted;
    // Validate request payload
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
    newId = (await response.json()).id;
    await expect.soft(items.items.last()).toHaveText(name);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("3. hover the new item", async () => {
    const last = items.items.last();
    await last.hover();
    await expect.soft(last).toHaveAttribute("title", name);
    await expect.soft(items.itemByTitle(name)).toHaveCount(1);
  });

  await test.step("4. reload the Items page", async () => {
    const loaded = await items.open();
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    const names = loaded.map((i) => i.name);
    // Last in id order among the items that existed when it was added (other tests may add items after it).
    const upToNew = loaded.filter((i) => i.id <= newId).map((i) => i.name);
    expect.soft(upToNew[upToNew.length - 1]).toBe(name);
    expect.soft(loaded.map((i) => i.id)).toEqual([...loaded.map((i) => i.id)].sort((a, b) => a - b));
    await expect.soft(items.items).toHaveText(names);
    const rows = await items.titlesAndTexts();
    expect.soft(rows.map((r) => r.title)).toEqual(names);
    expect.soft(rows.filter((r) => r.title !== r.text)).toEqual([]);
    await expect.soft(items.itemByTitle(name)).toHaveCount(1);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });
});
