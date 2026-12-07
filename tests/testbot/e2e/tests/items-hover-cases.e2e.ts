// Drafted with the Skyramp walk helper, then fitted to this package's page objects.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { ItemsPage } from "../pages/items-page";
import { LoginPage } from "../pages/login-page";
import { baseUrl, createItem, listItems, uiLogin, uniqueSuffix } from "../support/items-api";

test.describe("items list hover text", () => {
  test("every item listed on load has its full name as its title, in id order", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const ts = uniqueSuffix();
    const a = await createItem(request, `Hover check A ${ts}`);
    const b = await createItem(request, `Hover check B ${ts}`);

    const items = new ItemsPage(page);
    const loaded = await items.goto(baseUrl);

    // The list the page rendered is the one GET /api/items returned, row for row, in id order.
    await expect(items.rows).toHaveCount(loaded.length);
    expect(loaded.map((i) => i.id)).toEqual([...loaded.map((i) => i.id)].sort((x, y) => x - y));
    const rendered = await items.titlesAndTexts();
    expect(rendered).toEqual(loaded.map((i) => ({ title: i.name, text: i.name })));

    // The two items saved before the page opened, as GET /api/items returns them now.
    const now = await listItems(request);
    const savedA = now.find((i) => i.id === a.id);
    const savedB = now.find((i) => i.id === b.id);
    expect(savedA?.name).toBe(`Hover check A ${ts}`);
    expect(savedB?.name).toBe(`Hover check B ${ts}`);
    await expect(items.row(`Hover check A ${ts}`)).toHaveAttribute("title", `Hover check A ${ts}`);
    await expect(items.row(`Hover check B ${ts}`)).toHaveAttribute("title", `Hover check B ${ts}`);
    const names = rendered.map((r) => r.title);
    expect(names.indexOf(`Hover check A ${ts}`)).toBeLessThan(names.indexOf(`Hover check B ${ts}`));
  });

  test("an item added through the form shows its trimmed full name on hover without a reload", async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = uiLogin();
    const name = `Hover add ${uniqueSuffix()}`;
    const typed = `  ${name}  `;

    const login = new LoginPage(page);
    await login.goto(baseUrl);
    await login.signInAs(username, password);
    const items = new ItemsPage(page);
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await items.expectSignedInAs(username);
    await expect(items.rows).not.toHaveCount(0);

    let navigations = 0;
    page.on("framenavigated", (f) => { if (f === page.mainFrame()) navigations++; });
    await items.newItem.fill(typed);
    const responsePromise = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/items" && r.request().method() === "POST");
    await items.addItem.click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name: typed });
    expect(response.status()).toBe(201);

    await expect.poll(() => items.lastTitleAndText()).toEqual({ title: name, text: name });
    await expect(items.row(name)).toHaveAttribute("title", name);
    await expect(items.newItem).toHaveValue("");
    await expect(items.error).toBeHidden();
    expect(navigations).toBe(0);
  });

  test("a 300-character name is shown whole in the title", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `Long hover ${uniqueSuffix()} `.padEnd(300, "x");
    expect(name).toHaveLength(300);
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto(baseUrl);
    const row = items.row(name);
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute("title", name);
    expect(await row.getAttribute("title")).toHaveLength(300);
  });

  test("a name with markup and quote characters is shown literally in the title and the list", async ({ page, request }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = `<b>Bold</b> "quoted" & 'apos' ${uniqueSuffix()}`;
    await createItem(request, name);

    const items = new ItemsPage(page);
    await items.goto(baseUrl);
    const row = items.row(name);
    await expect(row).toHaveText(name);
    await expect(row).toHaveAttribute("title", name);
    expect(await row.evaluate((li) => li.textContent)).toBe(name);
    expect(await items.boldElementsIn(name)).toBe(0);
  });
});
