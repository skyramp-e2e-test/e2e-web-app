// Functional tests for renaming an item with PATCH /api/items/:id (EWA-14).
// Started from a Skyramp integration draft (POST /api/items, PATCH /api/items/{id}, GET /api/items).
import { test, SkyrampClient, getBaseUrl, getResponseValue, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };
type Client = InstanceType<typeof SkyrampClient>;
type Tracker = Parameters<Parameters<Client["withResourceTracker"]>[0]>[0];

function authHeaders(): Record<string, string> {
    // Definition of authentication header
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function bodyOf(response: { responseBody?: string }): any {
    return JSON.parse(response.responseBody || "null");
}

async function createItem(client: Client, tracker: Tracker, name: string): Promise<Item> {
    const headers = authHeaders();
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: headers,
    });
    const id = getResponseValue(itemsPostResponse, "id");
    // Track this resource for cleanup at the end of the test.
    tracker.trackForCleanup({
        label: "items_items",
        url: URL_localhost,
        path: "/api/items/{items}",
        method: "DELETE",
        headers: headers,
        pathParams: { items: id },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code of POST /api/items");
    assert.strictEqual(getResponseValue(itemsPostResponse, "name"), name);
    return bodyOf(itemsPostResponse) as Item;
}

async function patchItem(client: Client, path: string, body: string) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: path,
        method: "PATCH",
        body: body,
        headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    return { status: response.statusCode, body: bodyOf(response) };
}

async function listItems(client: Client): Promise<Item[]> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code of GET /api/items");
    return bodyOf(itemsGetResponse) as Item[];
}

async function storedName(client: Client, id: number): Promise<string | undefined> {
    const items = await listItems(client);
    return items.find((item) => item.id === id)?.name;
}

// Runs a test body with a Skyramp client and a tracker for the items it creates.
async function withClient(fn: (client: Client, tracker: Tracker) => Promise<void>) {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    await client.withResourceTracker(async (tracker) => fn(client, tracker));
}

test.describe("PATCH /api/items/:id", () => {
    // EWA-14 AC1
    test("valid rename responds 200 with same id, new name and original created_at", async () => {
        await withClient(async (client, tracker) => {
            const created = await createItem(client, tracker, uniqueSuffix("orig"));
            const newName = uniqueSuffix("renamed");

            const res = await patchItem(client, `/api/items/${created.id}`, JSON.stringify({ name: newName }));

            assert.strictEqual(res.status, 200, "status code");
            assert.deepStrictEqual(res.body, { id: created.id, name: newName, created_at: created.created_at });
        });
    });

    // EWA-14 AC1
    test("rename is persisted and a second item is untouched", async () => {
        await withClient(async (client, tracker) => {
            const a = await createItem(client, tracker, uniqueSuffix("a"));
            const bName = uniqueSuffix("b");
            const b = await createItem(client, tracker, bName);
            const a2 = uniqueSuffix("a2");
            const a3 = uniqueSuffix("a3");

            assert.strictEqual((await patchItem(client, `/api/items/${a.id}`, JSON.stringify({ name: a2 }))).status, 200);
            assert.strictEqual((await patchItem(client, `/api/items/${a.id}`, JSON.stringify({ name: a3 }))).status, 200);

            const items = await listItems(client);
            assert.deepStrictEqual(items.filter((i) => i.id === a.id).map((i) => i.name), [a3]);
            assert.deepStrictEqual(items.filter((i) => i.id === b.id).map((i) => i.name), [bName]);
            // Neither PATCH added a record or left a previous name behind.
            assert.deepStrictEqual(items.filter((i) => i.name === a.name || i.name === a2), []);
            assert.deepStrictEqual(items.filter((i) => i.name === a3).map((i) => i.id), [a.id]);
        });
    });

    // EWA-14 AC2
    test("unknown integer id responds 404 and alters no item", async () => {
        await withClient(async (client, tracker) => {
            const existingName = uniqueSuffix("bystander");
            const existing = await createItem(client, tracker, existingName);

            for (const id of ["999999999", "0"]) {
                const name = uniqueSuffix("x");
                const res = await patchItem(client, `/api/items/${id}`, JSON.stringify({ name }));
                assert.strictEqual(res.status, 404, `status code for id ${id}`);
                assert.strictEqual(typeof res.body?.error, "string", `JSON error body for id ${id}`);
                const items = await listItems(client);
                assert.deepStrictEqual(items.filter((i) => i.name === name), [], `no item named ${name}`);
                assert.strictEqual(items.find((i) => i.id === existing.id)?.name, existingName);
            }
        });
    });

    // EWA-14 AC2
    test("non-integer or out-of-range id responds 404 like an unknown id, not 500", async () => {
        await withClient(async (client) => {
            const missing = await patchItem(client, "/api/items/999999999", JSON.stringify({ name: "x" }));
            assert.strictEqual(missing.status, 404);
            assert.strictEqual(typeof missing.body?.error, "string");

            const results: Record<string, { status: number | undefined; error: string }> = {};
            for (const id of ["abc", "1.5", "2147483648"]) {
                const res = await patchItem(client, `/api/items/${id}`, JSON.stringify({ name: "x" }));
                results[id] = { status: res.status, error: typeof res.body?.error };
            }
            assert.deepStrictEqual(results, {
                abc: { status: 404, error: "string" },
                "1.5": { status: 404, error: "string" },
                "2147483648": { status: 404, error: "string" },
            });
        });
    });

    // EWA-14 AC3
    test("empty string name is rejected with 400 and stored name unchanged", async () => {
        await withClient(async (client, tracker) => {
            const keep = uniqueSuffix("keep");
            const item = await createItem(client, tracker, keep);

            const res = await patchItem(client, `/api/items/${item.id}`, JSON.stringify({ name: "" }));

            assert.strictEqual(res.status, 400, "status code");
            assert.strictEqual(typeof res.body?.error, "string", "JSON error body");
            assert.strictEqual(await storedName(client, item.id), keep);
        });
    });

    // EWA-14 AC3
    test("whitespace-only name is rejected with 400 and stored name unchanged", async () => {
        await withClient(async (client, tracker) => {
            const keep = uniqueSuffix("keep");
            const item = await createItem(client, tracker, keep);

            const results: Record<string, { status: number | undefined; error: string; stored?: string }> = {};
            for (const blank of ["   ", "\t\n"]) {
                const res = await patchItem(client, `/api/items/${item.id}`, JSON.stringify({ name: blank }));
                results[JSON.stringify(blank)] = { status: res.status, error: typeof res.body?.error, stored: await storedName(client, item.id) };
            }
            assert.deepStrictEqual(results, {
                '"   "': { status: 400, error: "string", stored: keep },
                '"\\t\\n"': { status: 400, error: "string", stored: keep },
            });
        });
    });

    // EWA-14 AC3
    test("missing, null or numeric name is rejected with 400 and stored name unchanged", async () => {
        await withClient(async (client, tracker) => {
            const keep = uniqueSuffix("keep");
            const item = await createItem(client, tracker, keep);

            const results: Record<string, { status: number | undefined; error: string; stored?: string }> = {};
            for (const body of ["{}", '{"name":null}', '{"name":123}']) {
                const res = await patchItem(client, `/api/items/${item.id}`, body);
                results[body] = { status: res.status, error: typeof res.body?.error, stored: await storedName(client, item.id) };
            }
            assert.deepStrictEqual(results, {
                "{}": { status: 400, error: "string", stored: keep },
                '{"name":null}': { status: 400, error: "string", stored: keep },
                '{"name":123}': { status: 400, error: "string", stored: keep },
            });
        });
    });
});
