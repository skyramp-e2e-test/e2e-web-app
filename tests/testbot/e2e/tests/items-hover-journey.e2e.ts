// Journey: sign in, add an item, and hover items to read their full names.
import { test, expect } from "@playwright/test";
import { checkRequestPayload } from "@skyramp/skyramp";
import { ItemsPage, createItemThroughApi, requiredEnv, runId, signIn } from "../items-page";

test("signed-in user adds an item and reads full item names on hover", async ({ page, request }) => {
  const email = requiredEnv("SKYRAMP_UI_USERNAME");
  const password = requiredEnv("SKYRAMP_UI_PASSWORD");
  const run = runId();
  const longPrefix = `Hover-long-${run}-`;
  const longName = longPrefix + "x".repeat(300 - longPrefix.length);
  const newName = `Hover-journey-${run}`;
  await createItemThroughApi(request, longName);

  const items = new ItemsPage(page);

  await test.step("1. sign in and land on /items", async () => {
    const loaded = items.page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await signIn(items.page, email, password);
    await expect(items.page).toHaveURL(/\/items$/);
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await loaded;
  });

  await test.step("2. hover the pre-created long item", async () => {
    const li = items.item(longName);
    await li.hover();
    expect.soft(await li.getAttribute("title")).toBe(longName);
    await expect.soft(li).toHaveAttribute("title", longName);
    await expect.soft(li).toHaveText(longName);
  });

  await test.step("3. add a new item through the form", async () => {
    const body = await items.addItem(newName);
    checkRequestPayload(body, { name: newName });
    await expect.soft(items.item(newName)).toHaveText(newName);
    await expect.soft.poll(() => items.lastItemText()).toBe(newName);
    await expect.soft(items.itemError).toBeHidden();
  });

  await test.step("4. hover the new item", async () => {
    const added = items.item(newName);
    await added.hover();
    await expect.soft(added).toHaveAttribute("title", newName);
  });

  await test.step("5. reload and hover the new item again", async () => {
    await items.goto();
    const li = items.item(newName);
    await li.hover();
    await expect.soft(li).toHaveAttribute("title", newName);
  });

  await test.step("outcome", async () => {
    await expect(items.userStatus).toHaveText(`Signed in as ${email}`);
    await expect(items.itemError).toBeHidden();
    const listed = await items.textsAndTitles();
    const longIndex = listed.findIndex((l) => l.text === longName);
    const newIndex = listed.findIndex((l) => l.text === newName);
    expect(longIndex).toBeGreaterThanOrEqual(0);
    expect(newIndex).toBeGreaterThan(longIndex);
    expect(listed.filter((l) => l.title !== l.text)).toEqual([]);
    expect(listed[longIndex].title).toBe(longName);
    expect(listed[longIndex].title).toHaveLength(300);
    expect(listed[newIndex].title).toBe(newName);
  });
});
