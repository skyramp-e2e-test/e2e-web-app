// Browser tests of the item-name length limit on the Items page (EWA-10 AC1, AC2).
// Started from a Skyramp walk recording of the add-item form.
// The app has no route to delete items: names start with "ewa10-" so they can be found and removed
// (.skyramp/cleanup/delete-ewa10-items.sh).
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';
import type { Page } from '@playwright/test';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
    viewport: { width: 1280, height: 900 },
});

// A name unique to this run, exactly `length` characters long.
function uniqueName(label: string, length: number): string {
    const prefix = `ewa10-${label}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}-`;
    return prefix.padEnd(length, "x").slice(0, length);
}

async function signIn(page: Page) {
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
        throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in through the login form");
    }
    await page.goto(`${baseUrl}/login`);
    await page.getByTestId("email-input").fill(username);
    await page.getByTestId("password-input").fill(password);
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
}

// Types `name` into the add-item form, submits it and checks the request the page sent.
async function submitName(page: Page, name: string) {
    await page.getByTestId("item-name-input").fill(name);
    const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    // Validate request payload
    checkRequestPayload(response.request().postDataJSON(), { name });
    return response;
}

function itemNamed(page: Page, name: string) {
    return page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
}

async function expectAddedAndShown(page: Page, name: string) {
    await expect(itemNamed(page, name)).toHaveCount(1);
    await expect(itemNamed(page, name)).toHaveText(name);
    await expect(page.getByTestId("item-name-input")).toHaveValue("");
    await expect(page.getByTestId("item-error")).toBeHidden();
}

async function expectRefusedWithLimit(page: Page, name: string) {
    await expect(page.getByTestId("item-error")).toBeVisible();
    await expect(page.getByTestId("item-error")).toContainText("60");
    await expect(itemNamed(page, name)).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(pageTimeout);
});

// EWA-10 AC2 on the Items page
test('adding a 60-character name shows it in the list, also after reload', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("u60", 60);
    expect(name).toHaveLength(60);
    await page.goto(`${baseUrl}/items`);
    await expect(page.getByTestId("add-item-submit")).toBeVisible();
    const response = await submitName(page, name);
    expect(response.status()).toBe(201);
    await expectAddedAndShown(page, name);
    await page.reload();
    await expect(itemNamed(page, name)).toHaveText(name);
});

// EWA-10 AC1 on the Items page
test('submitting a 61-character name shows the 60-character limit and does not list it', async ({ page }) => {
    page = newSkyrampPlaywrightPage(page);
    const name = uniqueName("u61", 61);
    expect(name).toHaveLength(61);
    await page.goto(`${baseUrl}/items`);
    await expect(page.getByTestId("add-item-submit")).toBeVisible();
    await submitName(page, name);
    await expectRefusedWithLimit(page, name);
    await page.reload();
    await expect(page.getByTestId("items-list")).toBeVisible();
    await expect(itemNamed(page, name)).toHaveCount(0);
});

// Journey: sign in, add a 60-character item, try a 61-character one, reload.
test('signed-in user adds a 60-character item and is refused a 61-character one', async ({ page }) => {
    test.setTimeout(60000);
    page = newSkyrampPlaywrightPage(page);
    const name60 = uniqueName("j60", 60);
    const name61 = uniqueName("j61", 61);

    await test.step('1. sign in on /login', async () => {
        await signIn(page);
    });

    await test.step('2. add a 60-character name', async () => {
        await submitName(page, name60);
        await expectAddedAndShown(page, name60);
    });

    await test.step('3. try a 61-character name', async () => {
        await submitName(page, name61);
        await expect.soft(page.getByTestId("item-error")).toBeVisible();
        await expect.soft(page.getByTestId("item-error")).toContainText("60");
        await expect.soft(itemNamed(page, name61)).toHaveCount(0);
    });

    await test.step('4. reload the Items page', async () => {
        await page.reload();
        await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${process.env.SKYRAMP_UI_USERNAME}`);
        await expect(itemNamed(page, name60)).toHaveText(name60);
        await expect(itemNamed(page, name61)).toHaveCount(0);
    });
});
