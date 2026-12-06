// Started from a Skyramp v1.3.56 contract draft for POST /api/items
// (skyramp generate contract rest http://localhost:3000/api/items --framework playwright --language javascript
//  --method POST --unique-field "name").
//
// Item names may be at most 80 characters (counted on the trimmed name the app stores); longer names are refused
// with 400. The items API has no delete route: every name a test here sends carries "itemlen-" so the run's records
// can be found (and removed by .skyramp/cleanup/item-name-length.sh).

import { test, SkyrampClient, checkSchema, getResponseValue, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

const TOO_LONG_ERROR = "name must be at most 80 characters";

const expectedItemsPostResponseBody = `{
    "created_at": "2026-12-06T00:00:00.000Z",
    "id": 1,
    "name": "Grocery list item"
}`;

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

/** A name unique to this run, padded with "Z" to exactly `length` characters. */
function uniqueNameOfLength(length: number): string {
    const base = uniqueSuffix("itemlen");
    assert.ok(base.length <= length, `unique prefix ${base} is longer than ${length}`);
    return base + "Z".repeat(length - base.length);
}

async function postItem(client: SkyrampClient, name: string) {
    return client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
    const response = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: authHeaders() });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return JSON.parse(response.responseBody) as Item[];
}

/** Posts `sent`, checks it is created (201) with `stored` as its name, and that GET /api/items lists it by id. */
async function assertCreatedAndListed(sent: string, stored: string) {
    const client = new SkyrampClient();
    const itemsPostResponse = await postItem(client, sent);

    assert.strictEqual(itemsPostResponse.statusCode, 201, `status code; body: ${itemsPostResponse.responseBody}`);
    assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), "schema should match");
    assert.strictEqual(getResponseValue(itemsPostResponse, "name"), stored, "name in the response");
    const id = Number(getResponseValue(itemsPostResponse, "id"));
    assert.ok(Number.isInteger(id), `id should be numeric, got ${getResponseValue(itemsPostResponse, "id")}`);

    const listed = (await listItems(client)).filter((item) => item.id === id);
    assert.strictEqual(listed.length, 1, `item ${id} listed by GET /api/items`);
    assert.strictEqual(listed[0].name, stored, "name listed by GET /api/items");
    assert.strictEqual(listed[0].name.length, stored.length, "length of the listed name");
}

/** Posts `name`, checks it is refused with 400 and the length error, and that nothing with that name is stored. */
async function assertRefusedAsTooLong(name: string) {
    const client = new SkyrampClient();
    const itemsPostResponse = await postItem(client, name);

    assert.strictEqual(itemsPostResponse.statusCode, 400, `status code; body: ${itemsPostResponse.responseBody}`);
    assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: TOO_LONG_ERROR }, "error body");

    const stored = (await listItems(client)).filter((item) => item.name === name || item.name === name.trim());
    assert.deepStrictEqual(stored, [], "no item stored with the refused name");
}

test("accepts a name of exactly 80 characters and stores it as sent", async () => {
    const name = uniqueNameOfLength(80);
    assert.strictEqual(name.length, 80);
    await assertCreatedAndListed(name, name);
});

test("accepts an ordinary name well under 80 characters", async () => {
    const name = `Grocery list item ${uniqueSuffix("itemlen")}`;
    assert.ok(name.length > 8 && name.length < 80, `name length ${name.length}`);
    await assertCreatedAndListed(name, name);
});

test("accepts a 9-character name", async () => {
    await assertCreatedAndListed("ABCDEFGHI", "ABCDEFGHI");
});

test("applies the limit to the trimmed name: 80 characters with surrounding spaces is accepted", async () => {
    const name = uniqueNameOfLength(80);
    await assertCreatedAndListed(`  ${name}  `, name);
});

test("refuses a name of 81 characters with 400 and stores nothing", async () => {
    const name = uniqueNameOfLength(81);
    assert.strictEqual(name.length, 81);
    await assertRefusedAsTooLong(name);
});

test("refuses a 10,000-character name with 400, not a server error, and stores nothing", async () => {
    const name = uniqueNameOfLength(10000);
    assert.strictEqual(name.length, 10000);
    await assertRefusedAsTooLong(name);
});
