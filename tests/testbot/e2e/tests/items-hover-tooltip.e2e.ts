// The Items page gives each item its full name as its hover tooltip (title attribute).
// Drafted with the Skyramp walk helper, then fitted to the Items page object.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, LoginPage, createItem, uiLogin, uniqueSuffix } from "../support/items-page";

test.describe("Items page hover tooltip", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(15000);
  });

  test("every listed item carries its full name as its title when the page loads", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const u = uniqueSuffix();
    const names = [`Hover item A ${u}`, `Hover item B ${u}`];

    for (const name of names) await createItem(request, name);

    await items.goto();
    for (const name of names) {
      const li = items.itemTitled(name);
      await expect(li).toHaveCount(1);
      await expect(li).toHaveText(name);
      await expect(li).toHaveAttribute("data-testid", "item");
    }

    // No item without a title: each one's title equals its own visible text.
    const rows = await items.titlesAndTexts();
    const mismatched = rows.filter(([title, text]) => title !== text);
    expect(mismatched).toEqual([]);

    const first = items.itemTitled(names[0]);
    await first.hover();
    await expect(first).toHaveAttribute("title", names[0]);
  });

  test("an item added through the form gets its full-name title without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = uiLogin();
    const login = new LoginPage(page);
    const items = new ItemsPage(page);
    const name = `Form item ${uniqueSuffix()}`;

    await login.goto();
    await login.signInAs(username, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${username}`);
    await expect(items.itemNamed(name)).toHaveCount(0);

    let navigations = 0;
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navigations += 1;
    });

    await items.newItem.fill(name);
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);

    const li = items.itemNamed(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveAttribute("title", name);
    await expect(li).toHaveText(name);
    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();
    expect(navigations).toBe(0);
  });

  test("a name over 300 characters is given whole in the title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `Long item ${uniqueSuffix()} ` + "x".repeat(300) + " END";
    await createItem(request, name);

    await items.goto();
    const li = items.itemNamed(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveAttribute("data-testid", "item");
    await expect(li).toHaveAttribute("title", name);
    const title = await li.getAttribute("title");
    expect(title?.length).toBe(name.length);
    expect(title?.endsWith(" END")).toBe(true);
  });

  test("a name with HTML-like and quote characters is shown in the title exactly as typed", async ({
    page,
    request,
  }) => {
    page = newSkyrampPlaywrightPage(page);
    const items = new ItemsPage(page);
    const name = `<b>Hover & "quotes"</b> 'apos' ${uniqueSuffix()}`;
    await createItem(request, name);

    await items.goto();
    const li = items.itemNamed(name);
    await expect(li).toHaveCount(1);
    await expect(li).toHaveAttribute("data-testid", "item");
    await expect(li).toHaveAttribute("title", name);
    await expect(li).toHaveText(name);
    // No <b> (or any other element) is created inside the list item: it holds only text.
    await expect.poll(() => li.evaluate((el) => el.children.length)).toBe(0);
  });
});
