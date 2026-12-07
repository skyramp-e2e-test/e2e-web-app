// Journey: sign in, add an item with a long name, and hover it to read the full name.
import { test, expect, checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, type StoredItem, appUrl, runTag } from "../support/items-page";

test("sign in, add an item with a long name and hover it to read the full name", async ({ page }) => {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");

  const stored = `Quarterly report for the north-east regional sales team, draft ${runTag()}`;
  const typed = `  ${stored}  `;
  const items = new ItemsPage(page);
  const ui = items.page;
  let before: StoredItem[] = [];
  let n = 0;
  const shown = (list: StoredItem[]) => list.map((i) => ({ text: i.name, title: i.name }));

  await test.step("1. open home and click Login", async () => {
    await ui.goto(`${appUrl}/`);
    await ui.getByTestId("nav-login").click();
    await expect.soft(ui.getByTestId("login-form")).toBeVisible();
  });

  await test.step("2. sign in and land on Items", async () => {
    await ui.getByLabel("Email").fill(username);
    await ui.getByLabel("Password").fill(password);
    const loaded = ui.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET");
    await ui.getByRole("button", { name: "Sign in" }).click();
    await ui.waitForURL("**/items");
    before = (await (await loaded).json()) as StoredItem[];
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add an item through the form", async () => {
    await expect.poll(() => items.items.count()).toBe(before.length);
    n = await items.items.count();
    const after = ui.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "GET",
    );
    const body = await items.addItem(typed);
    checkRequestPayload(body, { name: typed });
    await after;
    await expect.soft(items.items).toHaveCount(n + 1);
    await expect.soft(items.items.last()).toHaveText(stored);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("4. hover the new item and read every title", async () => {
    await items.items.last().hover();
    await expect.soft(items.items.last()).toHaveAttribute("title", stored);
    const entries = await items.entries();
    for (const [i, e] of entries.entries()) {
      expect.soft(e.title, `title of item ${i}`).toBe(e.text);
    }
    expect.soft(entries).toEqual([...shown(before), { text: stored, title: stored }]);
  });

  await test.step("5. reload and see the same list", async () => {
    const api = await items.reload();
    expect.soft(api.map((i) => i.name)).toEqual([...before.map((i) => i.name), stored]);
    await expect.soft(items.items).toHaveCount(n + 1);
    await expect.soft(items.items.last()).toHaveText(stored);
    await expect.soft(items.items.last()).toHaveAttribute("title", stored);
    await expect.configure({ soft: true }).poll(() => items.entries()).toEqual([...shown(before), { text: stored, title: stored }]);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
  });
});
