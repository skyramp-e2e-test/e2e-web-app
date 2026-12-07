// Items page tests for EWA-9 AC1 and EWA-9 AC2. Started from a Skyramp walk of the add-item flow.
// The app has no delete route for items: what these tests create is removed by
// .skyramp/cleanup/remove-ewa9-items.sh (names starting "EWA9 ", and blank names).
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
    viewport: { width: 1280, height: 900 },
});

function credentials() {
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
    const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.getByRole("button", { name: "Sign in" }).click();
    await loaded;
    await page.waitForURL(`${baseUrl}/items`);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
}

// The entries' texts (callers wait for GET /api/items, which fills the list, before reading).
async function itemTexts(page: Page): Promise<string[]> {
    await page.getByTestId("items-list").waitFor({ state: "attached" });
    return page.getByTestId("item").allTextContents();
}

async function gotoItems(page: Page) {
    const loaded = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "GET");
    await page.goto(`${baseUrl}/items`);
    await loaded;
}

async function addItem(page: Page, name: string) {
    await page.getByLabel("New item").fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Add item" }).click();
    const response = await responsePromise;
    checkRequestPayload(response.request().postDataJSON(), { name });
    expect(response.status()).toBe(201);
}

// The user is told the name is required: the browser's own validation message on the input,
// or the page's error line saying "name is required" (the message the base app gave).
async function expectNameRequiredMessage(page: Page) {
    await expect.poll(async () => {
        const native = await page.getByLabel("New item").evaluate((el: HTMLInputElement) => !el.validity.valid && el.validationMessage !== "");
        if (native) return "shown";
        const error = page.getByTestId("item-error");
        if ((await error.isVisible()) && (await error.textContent()) === "name is required") return "shown";
        return "not shown";
    }, { message: "a message that the name is required" }).toBe("shown");
}

function blankCount(texts: string[]) {
    return texts.filter((t) => t.trim() === "").length;
}

// Tries to add `value` as a name and checks it is refused with a message and adds nothing,
// also after a reload. Entries other tests add at the same time are not counted.
async function expectAddRefused(page: Page, value: string) {
    const before = await itemTexts(page);
    await page.getByLabel("New item").fill(value);
    await page.getByRole("button", { name: "Add item" }).click();
    await test.step("a message says the name is required", async () => {
        await expectNameRequiredMessage(page);
    });
    await test.step("no blank entry is added", async () => {
        const after = await itemTexts(page);
        expect.soft(blankCount(after)).toBe(blankCount(before));
        expect.soft(after.slice(0, before.length)).toEqual(before);
    });
    await test.step("after a reload the list has no new blank entry", async () => {
        await gotoItems(page);
        const reloaded = await itemTexts(page);
        expect.soft(blankCount(reloaded)).toBe(blankCount(before));
        expect.soft(reloaded.slice(0, before.length)).toEqual(before);
    });
}

test.describe("Items page", () => {
    test.beforeEach(async ({ page }) => {
        page.setDefaultTimeout(pageTimeout);
    });

    test("sign in, add an item, and see its name still listed after reloading", async ({ page }) => {
        test.setTimeout(60000);
        page = newSkyrampPlaywrightPage(page);
        const name = `EWA9 keep ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
        const { username } = credentials();
        let before: string[] = [];

        await test.step("1. sign in", async () => {
            await signIn(page);
        });

        await test.step("2. add an item", async () => {
            before = await itemTexts(page);
            await addItem(page, name);
            await expect(page.getByTestId("item").filter({ hasText: name })).toHaveText([name]);
            const after = await itemTexts(page);
            expect.soft(after.slice(0, before.length)).toEqual(before);
            expect.soft(after.indexOf(name)).toBeGreaterThanOrEqual(before.length);
            await expect.soft(page.getByLabel("New item")).toHaveValue("");
            await expect.soft(page.getByTestId("item-error")).toBeHidden();
        });

        await test.step("3. reload the page", async () => {
            await gotoItems(page);
            await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
            await expect(page.getByTestId("item").filter({ hasText: name })).toHaveText([name]);
            const reloaded = await itemTexts(page);
            expect(reloaded.slice(0, before.length)).toEqual(before);
            expect(reloaded.filter((t) => t === name)).toEqual([name]);
            await expect(page.getByTestId("item-error")).toBeHidden();
        });
    });

    test("clicking Add item with the name empty shows that the name is required and adds nothing", async ({ page }) => {
        test.setTimeout(60000);
        page = newSkyrampPlaywrightPage(page);
        await signIn(page);
        await expectAddRefused(page, "");
    });

    test("adding a whitespace-only name shows that the name is required and adds nothing", async ({ page }) => {
        test.setTimeout(60000);
        page = newSkyrampPlaywrightPage(page);
        await signIn(page);
        await expectAddRefused(page, "   ");
        await expect(page.getByTestId("item").filter({ hasText: /^\s+$/ })).toHaveCount(0);
    });

    test("try to add an item with no name, get told why, then add a named one", async ({ page }) => {
        test.setTimeout(90000);
        page = newSkyrampPlaywrightPage(page);
        const name = `EWA9 named ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
        const { username } = credentials();
        let start: string[] = [];

        await test.step("1. sign in", async () => {
            await signIn(page);
            start = await itemTexts(page);
        });

        await test.step("2. click Add item with the name empty", async () => {
            const before = await itemTexts(page);
            await page.getByRole("button", { name: "Add item" }).click();
            await expectNameRequiredMessage(page).catch((e) => expect.soft(e, "empty name message").toBeUndefined());
            expect.soft(blankCount(await itemTexts(page))).toBe(blankCount(before));
        });

        await test.step("3. type only spaces and click Add item", async () => {
            const before = await itemTexts(page);
            await page.getByLabel("New item").fill("   ");
            await page.getByRole("button", { name: "Add item" }).click();
            await expectNameRequiredMessage(page).catch((e) => expect.soft(e, "whitespace name message").toBeUndefined());
            expect.soft(blankCount(await itemTexts(page))).toBe(blankCount(before));
        });

        await test.step("4. reload the page", async () => {
            await gotoItems(page);
            const reloaded = await itemTexts(page);
            expect.soft(blankCount(reloaded)).toBe(blankCount(start));
            expect.soft(reloaded.slice(0, start.length)).toEqual(start);
        });

        await test.step("5. add a named item", async () => {
            await addItem(page, name);
            await expect(page.getByTestId("item").filter({ hasText: name })).toHaveText([name]);
            await expect(page.getByTestId("item-error")).toBeHidden();
            await expect(page.getByLabel("New item")).toHaveValue("");
            await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
            const after = await itemTexts(page);
            expect(blankCount(after)).toBe(blankCount(start));
            expect(after.slice(0, start.length)).toEqual(start);
            expect(after.filter((t) => t === name)).toEqual([name]);
        });
    });
});
