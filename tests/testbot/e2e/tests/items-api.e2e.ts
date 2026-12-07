// Contract tests for POST /api/items and GET /api/items (EWA-9 AC1, EWA-9 AC2, and the
// README's POST /api/items contract). Started from a Skyramp contract draft.
// The app has no delete route for items, so the items these tests create stay in the app;
// every name they send starts with "testbot-" so .skyramp/cleanup/items.sh can find them.
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
    // Definition of authentication header
    const headers: Record<string, string> = { "Content-Type": "application/json", ...extra };
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function postItem(client: SkyrampClient, body: string, headers = authHeaders()) {
    return client.sendRequest({ url: URL, path: "/api/items", method: "POST", body, headers });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
    const res = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: authHeaders() });
    assert.strictEqual(res.statusCode, 200, 'GET /api/items status code');
    return JSON.parse(res.responseBody) as Item[];
}

// A refused POST must answer 400 with {"error": "name is required"} and store nothing:
// no item with an id above the highest one seen before the request may carry the given name.
async function expectRefused(client: SkyrampClient, body: string, headers = authHeaders()) {
    const before = await listItems(client);
    const maxIdBefore = before.reduce((m, i) => Math.max(m, i.id), 0);
    const res = await postItem(client, body, headers);
    const after = await listItems(client);
    // Items this request could have created: any new item whose name is blank (what an empty,
    // whitespace-only, missing or non-string name is stored as) or the id the response returned.
    let returnedId: unknown = undefined;
    try { returnedId = JSON.parse(res.responseBody).id; } catch { /* not JSON */ }
    const stored = after.filter((i) => i.id > maxIdBefore && (i.id === returnedId || i.name.trim() === ''));
    assert.deepStrictEqual(
        { status: res.statusCode, body: res.responseBody ? JSON.parse(res.responseBody) : null, stored },
        { status: 400, body: { error: 'name is required' }, stored: [] },
        `POST /api/items ${body} must be refused with 400 and store nothing`,
    );
}

// contract test for /api/items POST
test('POST /api/items with a name answers 201 with the created item, stored with that name', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    const name = `testbot-Widget ${unique()}`;

    // Expected Response Body
    const expectedItemsPostResponseBody = `{
        "created_at": "2026-12-07T21:00:00.000Z",
        "id": 7,
        "name": "testbot-Widget"
    }`;

    const itemsPostResponse = await postItem(client, JSON.stringify({ name }));

    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), 'schema should match');
    assert.strictEqual(getResponseValue(itemsPostResponse, "name"), name);
    const id = getResponseValue(itemsPostResponse, "id");
    assert.ok(Number.isInteger(id), `id ${id} should be an integer`);
    const createdAt = getResponseValue(itemsPostResponse, "created_at") as string;
    assert.ok(!Number.isNaN(Date.parse(createdAt)), `created_at ${createdAt} should be a timestamp`);

    const stored = (await listItems(client)).filter((i) => i.id === id);
    assert.deepStrictEqual(stored.map((i) => i.name), [name]);
});

test('POST /api/items trims spaces around the name', async () => {
    const client = new SkyrampClient();
    const name = `testbot-Spaced ${unique()}`;
    const res = await postItem(client, JSON.stringify({ name: `  ${name}  ` }));
    assert.strictEqual(res.statusCode, 201, 'status code');
    assert.strictEqual(getResponseValue(res, "name"), name);
    const id = getResponseValue(res, "id");
    const stored = (await listItems(client)).filter((i) => i.id === id);
    assert.deepStrictEqual(stored.map((i) => i.name), [name]);
});

test('a created name is returned unchanged by GET /api/items afterwards', async () => {
    const client = new SkyrampClient();
    const name = `testbot-Persist ${unique()}`;
    const res = await postItem(client, JSON.stringify({ name }));
    assert.strictEqual(res.statusCode, 201, 'status code');
    const id = getResponseValue(res, "id");
    const created_at = getResponseValue(res, "created_at");
    const items = await listItems(client);
    assert.deepStrictEqual(items.filter((i) => i.id === id), [{ id, name, created_at }]);
});

test('POST /api/items with an empty name is refused with 400 and stores nothing', async () => {
    await expectRefused(new SkyrampClient(), JSON.stringify({ name: '' }));
});

test('POST /api/items with a whitespace-only name is refused with 400 and stores nothing', async () => {
    const client = new SkyrampClient();
    await expectRefused(client, JSON.stringify({ name: '   ' }));
    await expectRefused(client, JSON.stringify({ name: '\t\n' }));
});

test('POST /api/items without a name is refused with 400 and stores nothing', async () => {
    await expectRefused(new SkyrampClient(), JSON.stringify({}));
});

test('POST /api/items with a null name is refused with 400 and stores nothing', async () => {
    await expectRefused(new SkyrampClient(), JSON.stringify({ name: null }));
});

test('POST /api/items with a numeric name is refused with 400 and stores nothing', async () => {
    await expectRefused(new SkyrampClient(), JSON.stringify({ name: 123 }));
});

test('POST /api/items with a form body that has no name field is refused with 400 and stores nothing', async () => {
    await expectRefused(new SkyrampClient(), `other=testbot-${unique()}`,
        authHeaders({ "Content-Type": "application/x-www-form-urlencoded" }));
});
