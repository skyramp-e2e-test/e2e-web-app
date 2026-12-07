// Adding an item with a 60-character name on the Items page (EWA-10 AC2).
// Started from a Skyramp walk recording of the Items page, then strengthened.
// The app has no route that deletes an item, so each added item stays; its name is run-unique.

// Import of required libraries
import { test, checkRequestPayload, expect, getBaseUrl, newSkyrampPlaywrightPage } from '@skyramp/skyramp';

const pageTimeout = 15000;

// URL for test requests
const baseUrl = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

test.use({
    viewport: { width: 1280, height: 900 },
});

// A run-unique name of exactly 60 characters.
function unique60(): string {
    return (`w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}-` + "y".repeat(60)).slice(0, 60);
}

function loginCredentials() {
    // Credential(s) read from the environment — never recorded into this file.
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
        throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: this test signs in through the login page");
    }
    return { username, password };
}

async function signIn(page: any, username: string, password: string) {
    await page.goto(`${baseUrl}/login`);
    await page.getByLabel("Email").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
}

async function addItem(page: any, name: string) {
    await page.getByTestId("item-name-input").fill(name);
    const responsePromise = page.waitForResponse((r: any) => r.url().endsWith("/api/items") && r.request().method() === "POST");
    await page.getByTestId("add-item-submit").click();
    const response = await responsePromise;
    // Validate request payload
    checkRequestPayload(response.request().postDataJSON(), { name });
    return response;
}

test('a 60-character name added on the Items page is shown in the list', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = loginCredentials();
    const name = unique60();
    expect(name).toHaveLength(60);

    await signIn(page, username, password);
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);

    await addItem(page, name);
    const added = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
    await expect(added).toHaveCount(1);
    await expect(added).toHaveText(name);
    await expect(page.getByTestId("item-error")).toBeHidden();

    await page.reload();
    const afterReload = page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });
    await expect(afterReload).toHaveCount(1);
    await expect(afterReload).toHaveText(name);
});

test('user adds an item with a 60-character name and it stays after a reload', async ({ page }) => {
    test.setTimeout(60000);
    page.setDefaultTimeout(pageTimeout);
    // Wrap playwright page with Skyramp page
    page = newSkyrampPlaywrightPage(page);
    const { username, password } = loginCredentials();
    const name = unique60();
    const itemNamed = () => page.getByTestId("items-list").getByTestId("item").filter({ hasText: name });

    await test.step("1. /login: sign in as the test user", async () => {
        await signIn(page, username, password);
        await expect.soft(page).toHaveURL(/\/items$/);
        await expect.soft(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
    });

    await test.step("2. /items: add a 60-character item", async () => {
        await expect.soft(page.getByLabel("New item")).toBeVisible();
        await addItem(page, name);
        await expect.soft(itemNamed()).toHaveText(name);
        await expect.soft(page.getByTestId("item-error")).toBeHidden();
    });

    await test.step("3. /items: reload and see the item is still listed", async () => {
        await page.reload();
        await expect(page.getByTestId("user-status")).toHaveText(`Signed in as ${username}`);
        await expect(itemNamed()).toHaveCount(1);
        await expect(itemNamed()).toHaveText(name);
        await expect(page.getByTestId("item-error")).toBeHidden();
    });
});
