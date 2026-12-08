// Started from a Skyramp v1.3.56 integration draft (POST /api/items, PATCH /api/items/:id, GET /api/items).
// Checks EWA-14 AC1, AC2 and AC3.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, getResponseValue, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

// Definition of authentication header
function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function parseBody(response: any): any {
    return JSON.parse(response.responseBody);
}

// Runs a test body with Skyramp's client and resource tracker. The app has no DELETE route for
// items, so the tracked delete answers 404 (counted as clean) and created items stay behind.
async function withClient(fn: (client: any, tracker: any) => Promise<void>) {
    const client = new SkyrampClient();
    await client.withResourceTracker(async (tracker: any) => fn(client, tracker));
}

async function createItem(client: any, tracker: any, name: string): Promise<Item> {
    const headers = authHeaders();
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: headers,
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'create status code');
    const id = getResponseValue(itemsPostResponse, "id");
    // Track this resource for cleanup at the end of the test.
    tracker.trackForCleanup({
        label: "items_items",
        url: URL_localhost,
        path: "/api/items/{items}",
        method: "DELETE",
        headers: headers,
        pathParams: { "items": id }
    });
    const item = parseBody(itemsPostResponse) as Item;
    assert.strictEqual(item.name, name, 'created name');
    return item;
}

async function patchItem(client: any, id: string | number, body?: string) {
    const request: any = {
        url: URL_localhost,
        path: "/api/items/{items}",
        method: "PATCH",
        headers: authHeaders(),
        pathParams: { "items": String(id) }
    };
    if (body !== undefined) request.body = body;
    return client.sendRequest(request);
}

async function listItems(client: any): Promise<Item[]> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders()
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'list status code');
    return parseBody(itemsGetResponse) as Item[];
}

async function readItem(client: any, id: number): Promise<Item | undefined> {
    return (await listItems(client)).find((i) => i.id === id);
}

function assertErrorBody(response: any) {
    const body = parseBody(response);
    assert.strictEqual(typeof body.error, 'string', 'JSON error field');
    assert.ok(body.error.length > 0, 'error message is not empty');
}

test.describe('PATCH /api/items/:id', () => {
    test('a rename of an existing item answers with the changed item (EWA-14 AC1)', async () => {
        test.setTimeout(30000);
        await withClient(async (client, tracker) => {
            const created = await createItem(client, tracker, uniqueSuffix("Orig A"));

            const itemsItemsPatchResponse = await patchItem(client, created.id, JSON.stringify({ name: "Renamed A" }));

            assert.strictEqual(itemsItemsPatchResponse.statusCode, 200);
            assert.deepStrictEqual(parseBody(itemsItemsPatchResponse), {
                id: created.id,
                name: "Renamed A",
                created_at: created.created_at,
            });
        });
    });

    test('rename ignores id and created_at sent in the body', async () => {
        test.setTimeout(30000);
        await withClient(async (client, tracker) => {
            const created = await createItem(client, tracker, uniqueSuffix("Orig A"));

            const response = await patchItem(client, created.id,
                JSON.stringify({ name: "Renamed B", id: 999999, created_at: "2000-01-01" }));

            assert.strictEqual(response.statusCode, 200);
            assert.deepStrictEqual(parseBody(response), {
                id: created.id,
                name: "Renamed B",
                created_at: created.created_at,
            });
            assert.deepStrictEqual(await readItem(client, created.id), {
                id: created.id,
                name: "Renamed B",
                created_at: created.created_at,
            });
        });
    });

    test('a later read shows the latest name (EWA-14 AC1)', async () => {
        test.setTimeout(30000);
        await withClient(async (client, tracker) => {
            const created = await createItem(client, tracker, uniqueSuffix("Orig A"));

            for (const name of ["Renamed A", "Renamed A2", "Ünïcødé 名前"]) {
                const response = await patchItem(client, created.id, JSON.stringify({ name }));
                assert.strictEqual(response.statusCode, 200, `status code for ${name}`);
                assert.deepStrictEqual(await readItem(client, created.id), {
                    id: created.id,
                    name,
                    created_at: created.created_at,
                }, `read back after renaming to ${name}`);
            }
        });
    });

    test('renaming one item leaves other items unchanged', async () => {
        test.setTimeout(30000);
        await withClient(async (client, tracker) => {
            const a = await createItem(client, tracker, uniqueSuffix("Orig A"));
            const b = await createItem(client, tracker, uniqueSuffix("Other"));
            const newName = uniqueSuffix("X");

            const response = await patchItem(client, a.id, JSON.stringify({ name: newName }));
            assert.strictEqual(response.statusCode, 200);

            const items = await listItems(client);
            assert.deepStrictEqual(items.find((i) => i.id === a.id), { ...a, name: newName });
            assert.deepStrictEqual(items.find((i) => i.id === b.id), b);
            assert.deepStrictEqual(items.filter((i) => i.name === newName).map((i) => i.id), [a.id]);
        });
    });

    test('an unknown id gets 404 (EWA-14 AC2)', async () => {
        test.setTimeout(30000);
        await withClient(async (client) => {
            for (const id of ["99999999", "2147483647", "0", "-1"]) {
                const response = await patchItem(client, id, JSON.stringify({ name: "x" }));
                assert.strictEqual(response.statusCode, 404, `status code for id ${id}`);
                assertErrorBody(response);
            }
        });
    });

    test('a rename of a missing id creates or changes nothing', async () => {
        test.setTimeout(30000);
        await withClient(async (client, tracker) => {
            const existing = await createItem(client, tracker, uniqueSuffix("Other"));
            const sentName = uniqueSuffix("x");

            const response = await patchItem(client, "99999999", JSON.stringify({ name: sentName }));
            assert.strictEqual(response.statusCode, 404);

            const items = await listItems(client);
            assert.deepStrictEqual(items.filter((i) => i.name === sentName), [], 'no item has the sent name');
            assert.deepStrictEqual(items.find((i) => i.id === existing.id), existing);
        });
    });

    test('an id that cannot be an item id is answered 404 or 400, not a server error', async () => {
        test.setTimeout(30000);
        await withClient(async (client, tracker) => {
            const existing = await createItem(client, tracker, uniqueSuffix("Other"));
            const sentName = uniqueSuffix("x");
            const refusedWrongly: string[] = [];

            for (const id of ["abc", "1.5", "1e3", "2147483648"]) {
                const response = await patchItem(client, id, JSON.stringify({ name: sentName }));
                if (response.statusCode !== 404 && response.statusCode !== 400) {
                    refusedWrongly.push(`${id} answered ${response.statusCode}`);
                }
            }

            assert.deepStrictEqual(refusedWrongly, [], 'each id is answered 404 or 400');
            const items = await listItems(client);
            assert.deepStrictEqual(items.filter((i) => i.name === sentName), [], 'no item has the sent name');
            assert.deepStrictEqual(items.find((i) => i.id === existing.id), existing);
        });
    });

    test('an empty name gets 400 and the item is unchanged (EWA-14 AC3)', async () => {
        test.setTimeout(30000);
        await withClient(async (client, tracker) => {
            const created = await createItem(client, tracker, uniqueSuffix("Keep Me"));

            const response = await patchItem(client, created.id, JSON.stringify({ name: "" }));

            assert.strictEqual(response.statusCode, 400);
            assertErrorBody(response);
            assert.deepStrictEqual(await readItem(client, created.id), created);
        });
    });

    for (const [label, blank] of [["spaces", "   "], ["tab and newline", "\t\n"]]) {
        test(`a name of only ${label} gets 400 and the item is unchanged (EWA-14 AC3)`, async () => {
            test.setTimeout(30000);
            await withClient(async (client, tracker) => {
                const created = await createItem(client, tracker, uniqueSuffix("Keep Me"));

                const response = await patchItem(client, created.id, JSON.stringify({ name: blank }));

                assert.strictEqual(response.statusCode, 400);
                assertErrorBody(response);
                assert.deepStrictEqual(await readItem(client, created.id), created);
            });
        });
    }

    const refusedBodies: Array<[string, string | undefined]> = [
        ["an empty object", "{}"],
        ["a null name", JSON.stringify({ name: null })],
        ["a numeric name", JSON.stringify({ name: 123 })],
        ["an array name", JSON.stringify({ name: ["a"] })],
        ["no body", undefined],
    ];
    for (const [label, body] of refusedBodies) {
        test(`a rename with ${label} gets 400 like create, and the item is unchanged`, async () => {
            test.setTimeout(30000);
            await withClient(async (client, tracker) => {
                const created = await createItem(client, tracker, uniqueSuffix("Keep Me"));

                const response = await patchItem(client, created.id, body);

                assert.strictEqual(response.statusCode, 400);
                assertErrorBody(response);
                assert.deepStrictEqual(await readItem(client, created.id), created);
            });
        });
    }

    test('a rename trims the name as create does', async () => {
        test.setTimeout(30000);
        await withClient(async (client, tracker) => {
            const created = await createItem(client, tracker, uniqueSuffix("Orig A"));

            const response = await patchItem(client, created.id, JSON.stringify({ name: "  Padded  " }));

            assert.strictEqual(response.statusCode, 200);
            assert.strictEqual(parseBody(response).name, "Padded", 'name in response');
            assert.strictEqual((await readItem(client, created.id))?.name, "Padded", 'name read back');
        });
    });
});
