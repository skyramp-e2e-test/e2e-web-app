// Journey: sign in, add an item with a long name and read its full name on hover.
// The app has no route that deletes an item, so the item this test adds stays in the app; its name is unique.
import { test, checkRequestPayload, expect, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { baseUrl, expectEveryTitleEqualsText, expectListMatchesApi, listItems, readEntries } from "../support/items";

test.use({ viewport: { width: 1280, height: 900 } });

test("sign in, add an item with a long name and read its full name on hover", async ({ page, request }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(15000);
  page = newSkyrampPlaywrightPage(page);

  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (username === undefined || password === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in through the login page");
  }
  const name = `Walk item with a deliberately long name to read on hover ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const entry = page.getByTestId("item").filter({ hasText: name });
  let apiBefore = await listItems(request);

  await test.step("1. open / and click Login in the nav", async () => {
    await page.goto(`${baseUrl}/`);
    await page.getByTestId("nav-login").click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  await test.step("2. sign in on /login", async () => {
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("3. add an item with a long name through the form", async () => {
    apiBefore = await listItems(request);
    await page.getByTestId("item-name-input").fill(name);
    const postPromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/items") && r.request().method() === "POST",
    );
    await page.getByTestId("add-item-submit").click();
    const post = await postPromise;
    checkRequestPayload(post.request().postDataJSON(), { name });
    expect.soft(post.status()).toBe(201);
    await expect.soft(entry).toHaveCount(1);
    await expect.soft(entry).toHaveText(name);
    const apiAfter = await listItems(request);
    const index = apiAfter.findIndex((i) => i.name === name);
    expect.soft(index).toBeGreaterThanOrEqual(apiBefore.length);
    await expect.soft.poll(async () => (await readEntries(page))[index]).toEqual({ text: name, title: name });
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("4. hover the new item and read its title", async () => {
    await entry.hover();
    const byTitle = page.getByTitle(name, { exact: true });
    await expect.soft(byTitle).toBeVisible();
    await expect.soft(byTitle).toHaveCount(1);
    await expect.soft(byTitle).toHaveAttribute("data-testid", "item");
    await expect.soft(entry).toHaveAttribute("title", name);
    await expect.soft(async () => expectEveryTitleEqualsText(page)).toPass();
  });

  await test.step("5. reload /items: the item keeps its text and title", async () => {
    await page.reload();
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(entry).toHaveCount(1);
    await expect.soft(entry).toHaveAttribute("title", name);
    await expect.soft(entry).toHaveText(name);
    const apiAfter = await listItems(request);
    const index = apiAfter.findIndex((i) => i.name === name);
    expect.soft(index).toBeGreaterThanOrEqual(apiBefore.length);
    await expect.soft(async () => expect((await readEntries(page))[index]).toEqual({ text: name, title: name })).toPass();
    await expect.soft(async () => expectListMatchesApi(page, request, apiAfter.slice(0, index + 1))).toPass();
    await expect.soft(async () => expectEveryTitleEqualsText(page)).toPass();
    await expect.soft(page.getByTestId("item-name-input")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});
