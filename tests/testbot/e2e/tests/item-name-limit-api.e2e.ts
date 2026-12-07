// Item name length limit on POST /api/items (EWA-10 AC1, EWA-10 AC2).
// Started from a Skyramp contract draft for POST /api/items, then extended to each case.
// The app has no route that deletes an item, so the items the accepted-name tests create stay
// in the app; each has a run-unique name so reruns and parallel runs never collide.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, getResponseValue } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

const NAME_LIMIT = 60;

// A run-unique name of exactly `length` characters: a unique prefix padded with `pad`.
function uniqueName(length: number, pad: string): string {
    const prefix = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}-`;
    return (prefix + pad.repeat(length)).slice(0, length);
}

function authHeaders(): Record<string, string> {
    // Definition of authentication header
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function postItem(client: any, name: string) {
    // Execute Request
    return client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: authHeaders(),
    });
}

async function listItems(client: any): Promise<Array<{ id: number; name: string }>> {
    const response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    return JSON.parse(response.responseBody);
}

function namesMatching(items: Array<{ name: string }>, ...names: string[]) {
    return items.filter((item) => names.includes(item.name));
}

// Asserts the refusal the limit requires: 400 with a JSON body whose error is a string.
function assertRefused(response: any, label: string) {
    assert.strictEqual(response.statusCode, 400, `${label}: status code`);
    assert.strictEqual(typeof getResponseValue(response, "error"), 'string', `${label}: body.error is a string`);
}

test.describe('POST /api/items item name length limit', () => {
    // EWA-10 AC1: one past the limit is refused
    test('a 61-character name is refused with 400 and an error body', async () => {
        const client = new SkyrampClient();
        const name = uniqueName(NAME_LIMIT + 1, 'a');
        assert.strictEqual(name.length, 61);
        const response = await postItem(client, name);
        assertRefused(response, '61-character name');
        assert.deepStrictEqual(namesMatching(await listItems(client), name), [], '61-character name is not stored');
    });

    // EWA-10 AC1: the refusal message states the 60-character limit.
    // A 100-character name is past any limit the code could have, so this checks the message on its own.
    test('the refusal message states the 60-character limit', async () => {
        const client = new SkyrampClient();
        const response = await postItem(client, uniqueName(100, 'm'));
        assertRefused(response, '100-character name');
        const error = getResponseValue(response, "error");
        assert.ok(error.includes('60'), `error "${error}" states the limit 60`);
        assert.ok(!error.includes('80'), `error "${error}" states no limit of 80`);
    });

    // EWA-10 AC1: a refused over-long name is not stored
    test('refused 61- and 81-character names are not stored', async () => {
        const client = new SkyrampClient();
        const name61 = uniqueName(61, 'x');
        const name81 = uniqueName(81, 'x');
        assertRefused(await postItem(client, name61), '61-character name');
        assertRefused(await postItem(client, name81), '81-character name');
        const items = await listItems(client);
        assert.deepStrictEqual(namesMatching(items, name61), [], '61-character name is not stored');
        assert.deepStrictEqual(namesMatching(items, name81), [], '81-character name is not stored');
    });

    // EWA-10 AC1: the largest name the 80-character check lets through is still refused
    test('an 80-character name is refused with 400 and not stored', async () => {
        const client = new SkyrampClient();
        const name = uniqueName(80, 'e');
        assertRefused(await postItem(client, name), '80-character name');
        assert.deepStrictEqual(namesMatching(await listItems(client), name), [], '80-character name is not stored');
    });

    // EWA-10 AC1: a name far past the limit is refused
    test('a 300-character name is refused with 400 and not stored', async () => {
        const client = new SkyrampClient();
        const name = uniqueName(300, 'z');
        assertRefused(await postItem(client, name), '300-character name');
        assert.deepStrictEqual(namesMatching(await listItems(client), name), [], '300-character name is not stored');
    });

    // EWA-10 AC2: exactly 60 characters is added
    test('a 60-character name is added and listed', async () => {
        const client = new SkyrampClient();
        const name = uniqueName(NAME_LIMIT, 'y');
        assert.strictEqual(name.length, 60);
        const response = await postItem(client, name);
        assert.strictEqual(response.statusCode, 201, 'status code');
        assert.strictEqual(getResponseValue(response, "name"), name, 'created name');
        const id = getResponseValue(response, "id");
        assert.strictEqual(typeof id, 'number', 'created id is a number');
        const listed = (await listItems(client)).filter((item) => item.id === id);
        assert.deepStrictEqual(listed.map((item) => item.name), [name], 'GET /api/items lists the item with its 60-character name');
    });

    // EWA-10 AC2: a short name is added
    test('a short name is added and listed', async () => {
        const client = new SkyrampClient();
        const name = `item-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;
        assert.strictEqual(name.length, 11);
        const response = await postItem(client, name);
        assert.strictEqual(response.statusCode, 201, 'status code');
        assert.strictEqual(getResponseValue(response, "name"), name, 'created name');
        const id = getResponseValue(response, "id");
        const listed = (await listItems(client)).filter((item) => item.id === id);
        assert.deepStrictEqual(listed.map((item) => item.name), [name], 'GET /api/items lists the short name');
    });

    // The limit applies to the trimmed name: 60 after trimming is accepted and stored trimmed
    test('a padded name that is 60 characters after trimming is added trimmed', async () => {
        const client = new SkyrampClient();
        const name = uniqueName(NAME_LIMIT, 'p');
        const padded = `   ${name}   `;
        assert.strictEqual(padded.length, 66);
        const response = await postItem(client, padded);
        assert.strictEqual(response.statusCode, 201, 'status code');
        assert.strictEqual(getResponseValue(response, "name"), name, 'created name is trimmed');
        const id = getResponseValue(response, "id");
        const listed = (await listItems(client)).filter((item) => item.id === id);
        assert.deepStrictEqual(listed.map((item) => item.name), [name], 'GET /api/items lists the trimmed name');
    });

    // The limit applies to the trimmed name: 61 after trimming is refused
    test('a padded name that is 61 characters after trimming is refused and not stored', async () => {
        const client = new SkyrampClient();
        const name = uniqueName(61, 'q');
        const padded = `  ${name}  `;
        assert.strictEqual(padded.length, 65);
        assertRefused(await postItem(client, padded), 'padded 61-character name');
        assert.deepStrictEqual(namesMatching(await listItems(client), name, padded), [], 'neither the raw nor the trimmed name is stored');
    });
});
