// Contract tests for POST /api/items and the item-name length limit (EWA-10 AC1, AC2).
// Started from a Skyramp contract draft for POST /api/items.
// The app has no route to delete items: names start with "ewa10-" so they can be found and removed
// (.skyramp/cleanup/delete-ewa10-items.sh).
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

const LIMIT = 60;

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

// A name unique to this run, exactly `length` characters long.
function uniqueName(label: string, length: number): string {
    const prefix = `ewa10-${label}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}-`;
    return prefix.padEnd(length, "x").slice(0, length);
}

async function postItem(client: SkyrampClient, name: string) {
    return client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: authHeaders(),
    });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    return JSON.parse(response.responseBody) as Item[];
}

async function expectRefused(client: SkyrampClient, sent: string, stored: string) {
    const response = await postItem(client, sent);
    assert.strictEqual(response.statusCode, 400, 'status code');
    const error = getResponseValue(response, "error");
    assert.strictEqual(typeof error, "string", 'error is a string');
    assert.ok(String(error).includes(String(LIMIT)), `error states the ${LIMIT}-character limit, got: ${error}`);
    const items = await listItems(client);
    assert.strictEqual(items.filter((item) => item.name === stored).length, 0, 'refused name is not stored');
    return String(error);
}

async function expectAdded(client: SkyrampClient, sent: string, stored: string) {
    const response = await postItem(client, sent);
    assert.strictEqual(response.statusCode, 201, 'status code');
    const expectedItemsPostResponseBody = `{
        "created_at": "2026-12-07T00:00:00.000Z",
        "id": 1,
        "name": "ewa10-sample-item"
    }`;
    assert.ok(checkSchema(response, expectedItemsPostResponseBody), 'schema should match');
    const id = getResponseValue(response, "id");
    assert.strictEqual(typeof id, "number", 'id is a number');
    assert.strictEqual(getResponseValue(response, "name"), stored, 'name is stored as given (trimmed)');
    assert.notStrictEqual(getResponseValue(response, "created_at"), null, 'created_at is set');
    const items = await listItems(client);
    const listed = items.filter((item) => item.id === id);
    assert.strictEqual(listed.length, 1, 'the new item is listed');
    assert.strictEqual(listed[0].name, stored, 'the listed name is the full name');
}

// EWA-10 AC1: one character past the limit
test('refuses a 61-character name with a message stating the 60-character limit', async () => {
    const client = new SkyrampClient();
    const name = uniqueName("a1a", 61);
    assert.strictEqual(name.length, 61);
    await expectRefused(client, name, name);
});

// EWA-10 AC1: inside the 61-80 range
test('refuses a 70-character name', async () => {
    const client = new SkyrampClient();
    const name = uniqueName("a1x", 70);
    assert.strictEqual(name.length, 70);
    await expectRefused(client, name, name);
});

// EWA-10 AC1: well past the limit; the message names 60, not another number
test('refuses an 81-character name with a message stating 60, not 80', async () => {
    const client = new SkyrampClient();
    const name = uniqueName("a1b", 81);
    assert.strictEqual(name.length, 81);
    const error = await expectRefused(client, name, name);
    assert.ok(!error.includes("80"), `error does not state 80 as the limit, got: ${error}`);
});

// EWA-10 AC1: the limit counts the trimmed name
test('refuses a 61-character name surrounded by spaces', async () => {
    const client = new SkyrampClient();
    const name = uniqueName("a1c", 61);
    await expectRefused(client, `   ${name}   `, name);
});

// EWA-10 AC2: exactly at the limit
test('adds a name of exactly 60 characters and lists it in full', async () => {
    const client = new SkyrampClient();
    const name = uniqueName("a2a", 60);
    assert.strictEqual(name.length, 60);
    await expectAdded(client, name, name);
});

// EWA-10 AC2: an ordinary short name
test('adds a short name and lists it', async () => {
    const client = new SkyrampClient();
    const name = uniqueName("a2b", 22);
    await expectAdded(client, name, name);
});

// EWA-10 AC2: surrounding spaces do not count toward the limit and are not stored
test('adds a 60-character name surrounded by spaces, stored trimmed', async () => {
    const client = new SkyrampClient();
    const name = uniqueName("a2c", 60);
    await expectAdded(client, `  ${name}  `, name);
});

// EWA-10 AC2: characters outside the Basic Multilingual Plane count as one character each
test('adds a 50-character name made mostly of emoji', async () => {
    const client = new SkyrampClient();
    const prefix = `ewa10-a2d-${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}`;
    assert.strictEqual(prefix.length, 16);
    const name = prefix + "\u{1F600}".repeat(34);
    assert.strictEqual(Array.from(name).length, 50, '50 characters');
    assert.strictEqual(name.length, 84, '84 UTF-16 code units');
    await expectAdded(client, name, name);
});
