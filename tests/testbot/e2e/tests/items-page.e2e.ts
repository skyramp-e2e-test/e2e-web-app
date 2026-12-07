// Browser tests of the items page (EWA-9 AC1, EWA-9 AC2). Started from Skyramp walk recordings.
// The app has no delete route for items, so the items these tests create stay in the app;
// every name they add starts with "testbot-" so .skyramp/cleanup/items.sh can find them.
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page, Response } from '@playwright/test';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
    viewport: { width: 1280, height: 900 },
});

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

function credentials() {
    // Credential(s) read from the environment — never recorded into this file.
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
        throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: these tests sign in through /login");
    }
    return { username, password };
}

async function signIn(page: Page) {
    const { username, password } = credentials();
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    return username;
}

// The list's entries once the page has loaded them from GET /api/items.
async function loadedEntries(page: Page, load: () => Promise<unknown>) {
    const listed = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await load();
    await listed;
    await expect(page.getByTestId("items-list")).toBeVisible();
    return page.getByTestId("item").allTextContents();
}

// Every POST /api/items the page sends, with its answer.
function watchItemPosts(page: Page) {
    const posts: Response[] = [];
    page.on("response", (r) => {
        if (r.url().endsWith("/api/items") && r.request().method() === "POST") posts.push(r);
    });
    return posts;
}

// Submits the add-item form with `value` in New item and checks the page refuses it:
// either the browser blocks the submit with its validation message on New item (no POST sent),
// or the page answers with item-error saying the name is required. Either way nothing is stored.
async function expectEmptyNameRefused(page: Page, value: string) {
    const posts = watchItemPosts(page);
    const input = page.getByLabel("New item");
    await input.fill(value);
    const answered = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST", { timeout: 3000 }).catch(() => null);
    await page.getByRole("button", { name: "Add item" }).click();
    const post = await answered;
    if (post) {
        // A POST went out: the server must refuse it and the page must say so.
        checkRequestPayload(post.request().postDataJSON(), { name: value });
        expect({ status: post.status(), body: await post.json() }).toEqual({ status: 400, body: { error: "name is required" } });
        await expect(page.getByTestId("item-error")).toBeVisible();
        await expect(page.getByTestId("item-error")).toHaveText("name is required");
    } else {
        // No POST: the browser's own validation must have told the user.
        expect(await input.evaluate((el: HTMLInputElement) => el.validationMessage)).not.toBe("");
    }
    // Nothing was stored: none of the page's POSTs answered 201.
    expect(posts.map((p) => p.status()).filter((s) => s === 201)).toEqual([]);
}

test('an item added on the items page keeps its name after a reload', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const name = `testbot-Reload check ${unique()}`;

    await signIn(page);
    const before = await loadedEntries(page, () => page.reload());

    const responsePromise0 = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByLabel("New item").fill(name);
    await page.getByRole("button", { name: "Add item" }).click();
    const response0 = await responsePromise0;
    // Validate request payload
    checkRequestPayload(response0.request().postDataJSON(), { name });
    expect(response0.status()).toBe(201);
    await expect(page.getByTestId("item").filter({ hasText: name })).toHaveText([name]);
    await expect(page.getByTestId("item-error")).toBeHidden();
    await expect(page.getByLabel("New item")).toHaveValue("");

    const after = await loadedEntries(page, () => page.reload());
    // Every entry from before stays in place, and the new one is listed once, after them, with its exact name.
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.slice(before.length).filter((t) => t === name)).toEqual([name]);
    await expect(page.getByTestId("item").filter({ hasText: name })).toHaveText([name]);
});

test('submitting the items page with New item empty is refused with a message and adds nothing', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);

    await signIn(page);
    await loadedEntries(page, () => page.reload());
    await expectEmptyNameRefused(page, "");
});

test('submitting the items page with only spaces in New item is refused with a message and adds nothing', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);

    await signIn(page);
    await loadedEntries(page, () => page.reload());
    await expectEmptyNameRefused(page, "   ");
});

test('user signs in, adds a named item and still sees it after reloading the items page', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);
    const name = `testbot-Reload check ${unique()}`;
    let username = "";
    let before: string[] = [];

    await test.step("1. sign in at /login", async () => {
        username = await signIn(page);
        before = await loadedEntries(page, () => page.reload());
    });

    await test.step("2. add a named item on /items", async () => {
        const posted = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
        await page.getByLabel("New item").fill(name);
        await page.getByRole("button", { name: "Add item" }).click();
        const post = await posted;
        checkRequestPayload(post.request().postDataJSON(), { name });
        await expect.soft(page.getByTestId("item").filter({ hasText: name })).toHaveText([name]);
        await expect.soft(page.getByTestId("item-error")).toBeHidden();
        await expect.soft(page.getByLabel("New item")).toHaveValue("");
    });

    await test.step("3. reload /items", async () => {
        const after = await loadedEntries(page, () => page.reload());
        await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
        await expect(page.getByTestId("item-error")).toBeHidden();
        expect(after.slice(0, before.length)).toEqual(before);
        expect(after.slice(before.length).filter((t) => t === name)).toEqual([name]);
    });
});

test('user signs in, tries to add an item without a name and is told the name is required', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    page = newSkyrampPlaywrightPage(page);
    let username = "";
    const posts = watchItemPosts(page);

    await test.step("1. sign in at /login", async () => {
        username = await signIn(page);
        await loadedEntries(page, () => page.reload());
    });

    await test.step("2. submit New item empty", async () => {
        await expectEmptyNameRefused(page, "").catch((e) => { expect.soft(e, String(e)).toBeUndefined(); });
    });

    await test.step("3. submit New item with only spaces", async () => {
        await page.reload();
        await expectEmptyNameRefused(page, "   ").catch((e) => { expect.soft(e, String(e)).toBeUndefined(); });
    });

    await test.step("4. reload /items", async () => {
        await loadedEntries(page, () => page.reload());
        await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
        // Neither attempt stored an item: no POST the page sent was answered 201.
        expect(posts.map((p) => p.status()).filter((s) => s === 201)).toEqual([]);
    });
});
