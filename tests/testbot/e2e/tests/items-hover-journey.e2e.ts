// Journey: sign in, add an item and hover it to see its full name.
import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, runId } from "../pages/items-page";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item and hover it to see its full name", async ({ page }) => {
  page = newSkyrampPlaywrightPage(page);
  const email = process.env.SKYRAMP_UI_USERNAME as string;
  const password = process.env.SKYRAMP_UI_PASSWORD as string;
  const prefix = `Hover journey ${runId()} `;
  const name = prefix + "long name ".repeat(20).trim();
  const login = new LoginPage(page);
  const items = new ItemsPage(page);
  let before: (string | null)[] = [];

  // Only the items that were there before the add, plus the new one, in list order:
  // other tests may add items to the shared list at the same time.
  const relevantTitles = async () => {
    const all = (await items.titlesAndTexts()).map((i) => i.title);
    return all.filter((t, idx) => (idx < before.length && t === before[idx]) || t === name);
  };

  await test.step("1. sign in", async () => {
    await login.goto();
    const listLoaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await login.login(email, password);
    await page.waitForURL("**/items");
    const loaded: unknown[] = await (await listLoaded).json();
    await expect(items.items).toHaveCount(loaded.length);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
  });

  await test.step("2. add a long unique item through the form", async () => {
    before = (await items.titlesAndTexts()).map((i) => i.title);
    await items.addItem(name);
    await expect(items.itemByTitle(name)).toHaveCount(1);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.poll(relevantTitles).toEqual([...before, name]);
  });

  await test.step("3. hover the new item", async () => {
    const li = items.itemByTitle(name);
    await li.hover();
    expect.soft(await li.getAttribute("title")).toBe(name);
    await expect.soft(items.itemByText(name)).toHaveAttribute("title", name);
  });

  await test.step("4. reload and hover the item again", async () => {
    await page.reload();
    const li = items.itemByTitle(name);
    await expect(li).toHaveCount(1);
    await li.hover();
    await expect.soft(li).toHaveText(name);
    await expect.soft(items.itemByText(name)).toHaveAttribute("title", name);
    await expect.soft(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect.soft(items.newItemInput).toHaveValue("");
    await expect.soft(items.itemError).toBeHidden();
    await expect.poll(relevantTitles).toEqual([...before, name]);
  });
});
