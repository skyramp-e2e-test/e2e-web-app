// Journey: sign in, add an item through the form, and hover the items to read their full names.
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, baseUrl, expect, test } from "../support/items-page";

test("sign in, add a long-named item and read every item's full name on hover", async ({ page }) => {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  const name = `Hover journey item ${Date.now()} with a deliberately long name that would not fit on a narrow line of the list`;
  const items = new ItemsPage(page);

  await test.step("1. sign in", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect(items.list).toBeVisible();
  });

  await test.step("2. add an item with spaces around its name", async () => {
    await items.newItemInput.fill(`  ${name}  `);
    const posted = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST",
    );
    const relisted = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    await items.addButton.click();
    const response = await posted;
    checkRequestPayload(response.request().postDataJSON(), { name: `  ${name}  ` });
    const created = await response.json();
    const listed: { id: number; name: string }[] = await (await relisted).json();
    // The new item is the one with the highest id the page loaded before others add more.
    expect.soft(listed.filter((i) => i.id <= created.id).at(-1)?.name).toBe(name);
    await expect.soft(items.item(name)).toHaveText(name);
    await expect.soft(items.items).toHaveCount(listed.length);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
  });

  await test.step("3. hover the new item", async () => {
    const li = items.item(name);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", name);
    await expect.soft(li).toHaveText(name);
  });

  await test.step("4. hover every other item", async () => {
    const shown = await items.textsAndTitles();
    for (const { text, title } of shown) expect.soft(title, `tooltip of ${JSON.stringify(text)}`).toBe(text);
  });

  await test.step("5. reload the page", async () => {
    const loaded = await items.reload();
    await expect(items.items).toHaveCount(loaded.length);
    expect.soft(await items.items.allTextContents()).toEqual(loaded.map((i) => i.name));
    expect.soft(loaded.map((i) => i.name)).toContain(name);
    const li = items.item(name);
    await expect.soft(li).toHaveText(name);
    await expect.soft(li).toHaveAttribute("title", name);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.error).toBeHidden();
    const shown = await items.textsAndTitles();
    for (const { text, title } of shown) expect.soft(title, `tooltip of ${JSON.stringify(text)}`).toBe(text);
  });
});
