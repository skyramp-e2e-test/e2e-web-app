import { test, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage, createItem, uniqueName } from "../pages/items-page";

// The items API has no delete endpoint, so the uniquely named items these tests create stay in the app.

test.describe("Items list hover text", () => {
  test("every item listed on load has its full name as hover text and as visible text", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const names = [uniqueName("Hover A"), uniqueName("Hover B")];
    for (const name of names) await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();

    for (const name of names) {
      const entry = items.item(name);
      await expect(entry).toHaveCount(1);
      await expect(entry).toHaveAttribute("title", name);
      await expect(entry).toHaveText(name);
      await expect(items.titled(name)).toHaveCount(1);
    }

    // Every rendered entry carries a title equal to its own visible name.
    const entries = await items.entries();
    expect(entries.length).toBeGreaterThanOrEqual(names.length);
    for (const { title, text } of entries) {
      expect(title, `title of the entry ${JSON.stringify(text)}`).toBe(text);
    }
    expect(entries.filter((e) => e.title !== null && e.title !== "").length).toBe(entries.length);
  });

  test("a 300-character name appears whole in the hover text", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `${uniqueName("Long")}-`.padEnd(300, "x");
    expect(name.length).toBe(300);
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();

    const entry = items.titled(name);
    await expect(entry).toHaveCount(1);
    const title = await entry.getAttribute("title");
    expect(title?.length).toBe(300);
    expect(title).toBe(name);
    await expect(entry).toHaveText(name);
  });

  test("an item added through the form has its trimmed name as hover text without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("Added");
    const items = new ItemsPage(page);
    await items.goto();

    await items.nameInput.fill(`  ${name}  `);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await items.addButton.click();
    const response = await responsePromise;
    expect(response.request().postDataJSON()).toEqual({ name: `  ${name}  ` });
    expect(response.status()).toBe(201);

    // No reload: the entry is the one the page script renders after the save.
    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveAttribute("title", name);
    await expect(entry).toHaveText(name);
    await expect(items.titled(name)).toHaveCount(1);
    await expect(items.nameInput).toHaveValue("");
    await expect(items.error).toBeHidden();
  });

  test("a name with markup and quote characters is shown literally in the hover text", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName(`<b>bold</b> "q" & 'a'`);
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto();

    const entry = items.item(name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toHaveAttribute("title", name);
    expect(await entry.getAttribute("title")).toBe(name);
    expect(await entry.textContent()).toBe(name);
    // No markup is injected: the entry holds only its text, no child element such as <b>.
    expect(await entry.evaluate((el) => el.children.length)).toBe(0);
    await expect(items.titled(name)).toHaveCount(1);
  });
});
