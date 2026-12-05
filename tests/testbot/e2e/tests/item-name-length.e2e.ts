// Started from a Skyramp v1.3.56 contract draft:
// skyramp generate contract rest http://localhost:3000/api/items --framework playwright --language javascript \
//     --method POST --request-data {"name":"Item run-1"} --response-status-code 201 --unique-field "name"
//
// POST /api/items refuses names longer than 80 characters, counted after trimming (400), and still
// creates names within the limit (201). The app has no route that deletes an item, so the items the
// accepted cases create stay in the app; each carries a run-unique "len-<token>" name.

import { test, SkyrampClient, checkSchema, getResponseValue, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
    // Definition of authentication header
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

// A run-unique name of exactly `length` characters, with no surrounding whitespace.
function uniqueNameOfLength(length: number): string {
    const base = uniqueSuffix("len");
    return (base + "a".repeat(length)).slice(0, length);
}

function bodyOf(response: any): any {
    const body = response.responseBody;
    return typeof body === "string" ? JSON.parse(body) : body;
}

async function postItem(client: any, name: string) {
    return client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
}

async function listItems(client: any): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return bodyOf(response) as Item[];
}

const expectedItemsPostResponseBody = `{
    "created_at": "2026-12-05T12:00:00.000Z",
    "id": 1,
    "name": "Item run-1"
}`;

async function assertCreated(client: any, sent: string, stored: string) {
    const itemsPostResponse = await postItem(client, sent);
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), "schema should match");
    const id = getResponseValue(itemsPostResponse, "id");
    assert.strictEqual(typeof id, "number", "id is a number");
    assert.strictEqual(getResponseValue(itemsPostResponse, "name"), stored, "returned name");
    assert.notStrictEqual(getResponseValue(itemsPostResponse, "created_at"), null, "created_at present");

    const listed = (await listItems(client)).filter((item) => item.id === id);
    assert.strictEqual(listed.length, 1, "GET /api/items lists the created item once");
    assert.strictEqual(listed[0].name, stored, "listed name");
    assert.strictEqual(listed[0].name.length, stored.length, "listed name length");
}

async function assertRefusedAsTooLong(client: any, sent: string, storedIfAccepted: string) {
    const before = await listItems(client);
    const itemsPostResponse = await postItem(client, sent);
    assert.strictEqual(itemsPostResponse.statusCode, 400, "status code");
    const error = getResponseValue(itemsPostResponse, "error");
    assert.strictEqual(typeof error, "string", "error is a string");
    assert.ok(String(error).includes("80"), `error mentions the 80-character limit: ${error}`);

    const after = await listItems(client);
    assert.deepStrictEqual(
        after.filter((item) => item.name === storedIfAccepted || item.name === sent),
        [],
        "no item stored with the refused name"
    );
    // Other tests may add items at the same time, so only items with this name are counted.
    assert.strictEqual(
        after.filter((item) => item.name.startsWith(storedIfAccepted.slice(0, 20))).length,
        before.filter((item) => item.name.startsWith(storedIfAccepted.slice(0, 20))).length,
        "item count with this run's name is unchanged"
    );
}

test.describe("POST /api/items name length limit", () => {
    test("a name of exactly 80 characters is created and listed as sent", async () => {
        const client = new SkyrampClient();
        const name = uniqueNameOfLength(80);
        await assertCreated(client, name, name);
    });

    test("a name of 81 characters is refused with 400 and not stored", async () => {
        const client = new SkyrampClient();
        const name = uniqueNameOfLength(81);
        await assertRefusedAsTooLong(client, name, name);
    });

    test("80 characters wrapped in spaces are accepted and stored trimmed", async () => {
        const client = new SkyrampClient();
        const name = uniqueNameOfLength(80);
        await assertCreated(client, "   " + name + "   ", name);
    });

    test("81 characters wrapped in spaces are still refused with 400", async () => {
        const client = new SkyrampClient();
        const name = uniqueNameOfLength(81);
        await assertRefusedAsTooLong(client, "  " + name + "  ", name);
    });

    test("a 5000-character name is refused with 400, not a server error", async () => {
        const client = new SkyrampClient();
        const name = uniqueNameOfLength(5000);
        await assertRefusedAsTooLong(client, name, name);
    });

    test("a short ordinary name is still created and listed", async () => {
        const client = new SkyrampClient();
        const name = uniqueSuffix("Item");
        await assertCreated(client, name, name);
    });
});
