// Journey: sign in, add an item through the Items page, and hover it to read its full name, before and after a reload.
import { test, expect, checkRequestPayload, newSkyrampPlaywrightPage } from "@skyramp/skyramp";
import { baseUrl, listItems, uniqueName, type StoredItem } from "../items-api";

const pageTimeout = 15000;

test.use({ viewport: { width: 1280, height: 900 } });

test("signed-in user adds an item and reads its full name on hover, also after a reload", async ({ page }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(pageTimeout);
  page = newSkyrampPlaywrightPage(page);

  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (username === undefined || password === undefined) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in through the login page");
  }
  const name = `${uniqueName("Hover journey item")} with a deliberately long descriptive name so the list may cut it short`;
  const item = page.getByTestId("item").and(page.getByText(name, { exact: true }));

  await test.step("1. sign in on /login and land on /items", async () => {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${baseUrl}/items`);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
  });

  await test.step("2. add a long item name through the Add item form", async () => {
    await page.getByLabel("New item").fill(name);
    const postPromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    const getPromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.getByRole("button", { name: "Add item" }).click();
    const post = await postPromise;
    checkRequestPayload(post.request().postDataJSON(), { name });
    expect.soft(post.status()).toBe(201);
    await getPromise;
    // The order is what is checked here: the new item is the last entry.
    await expect.soft(item).toHaveText(name, { useInnerText: true });
    await expect.soft.poll(() => page.getByTestId("item").evaluateAll((els) => els.map((el) => el.textContent).pop())).toBe(name);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });

  await test.step("3. hover the new item and read its complete name", async () => {
    await item.hover();
    await expect.soft(item).toHaveAttribute("title", name);
    await expect.soft.poll(() => page.getByTestId("item").evaluateAll((els) => els.map((el) => el.getAttribute("title")).pop())).toBe(name);
  });

  await test.step("4. reload and hover the same item again; every item shows its own name", async () => {
    const getPromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.reload();
    const served = (await (await getPromise).json()) as StoredItem[];
    await expect(page.getByTestId("item")).toHaveCount(served.length);

    await item.hover();
    await expect.soft(item).toHaveText(name, { useInnerText: true });
    await expect.soft(item).toHaveAttribute("title", name);

    // The list is GET /api/items, by id: same names, count and order, each with a title equal to its text.
    const pairs = await page.getByTestId("item").evaluateAll((els) => els.map((el) => ({ text: el.textContent, title: el.getAttribute("title") })));
    expect.soft(pairs.map((p) => p.text)).toEqual(served.map((i) => i.name));
    expect.soft(pairs.map((p) => p.title)).toEqual(served.map((i) => i.name));

    // The item just added is stored with the full name and is still the last entry at the time of the reload.
    const stored = (await listItems()).filter((i) => i.name === name);
    expect.soft(stored).toHaveLength(1);
    expect.soft(served[served.length - 1]?.name).toBe(name);
    await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    await expect.soft(page.getByLabel("New item")).toHaveValue("");
    await expect.soft(page.getByTestId("item-error")).toBeHidden();
  });
});
