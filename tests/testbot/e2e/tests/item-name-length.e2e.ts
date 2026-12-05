// Started from a Skyramp v1.3.56 contract test draft:
// skyramp generate contract rest http://localhost:3000/api/items --framework playwright --language javascript --method POST
//
// POST /api/items: item names longer than 80 characters (counted after trimming) are refused with 400;
// names up to 80 characters are still created, and missing or blank names are still refused as required.

// Import of required libraries
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

// Definition of authentication header
function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

// A name of exactly `length` characters, unique to this run: a run tag padded with `fill`.
function runName(fill: string, length: number): string {
    const tag = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    return tag + fill.repeat(length - tag.length);
}

async function postItem(client: SkyrampClient, body: string) {
    return client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: body,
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
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return JSON.parse(response.responseBody as string) as Item[];
}

function maxId(items: Item[]): number {
    return items.reduce((max, item) => Math.max(max, item.id), 0);
}

function errorOf(response: { responseBody?: string }): unknown {
    return JSON.parse(response.responseBody as string).error;
}

// Expected Response Body of a created item
const expectedItemsPostResponseBody = `{
    "created_at": "2026-12-05T00:00:00.000Z",
    "id": 1,
    "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}`;

test("accepts names of 80 and 79 characters and stores them as sent", async () => {
    const client = new SkyrampClient();

    for (const length of [80, 79]) {
        const name = runName("a", length);
        assert.strictEqual(name.length, length);

        const itemsPostResponse = await postItem(client, JSON.stringify({ name }));

        assert.strictEqual(itemsPostResponse.statusCode, 201, `status code for a ${length}-character name`);
        assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), "schema should match");
        assert.strictEqual(getResponseValue(itemsPostResponse, "name"), name, "returned name equals the sent name");
        const id = Number(getResponseValue(itemsPostResponse, "id"));
        assert.ok(Number.isInteger(id) && id > 0, "returned id is a positive integer");

        const stored = (await listItems(client)).filter((item) => item.id === id);
        assert.strictEqual(stored.length, 1, `GET /api/items lists the item with id ${id}`);
        assert.strictEqual(stored[0].name, name, "listed name equals the sent name");
        assert.strictEqual(stored[0].name.length, length);
    }
});

test("refuses names of 81 and 10000 characters with 400 and stores nothing", async () => {
    const client = new SkyrampClient();
    const name81 = runName("b", 81);
    const name10000 = runName("b", 10000);
    assert.strictEqual(name81.length, 81);
    assert.strictEqual(name10000.length, 10000);

    // The 81-character name twice (a retry must be refused as well), then a much longer one.
    for (const name of [name81, name10000, name81]) {
        const before = await listItems(client);

        const itemsPostResponse = await postItem(client, JSON.stringify({ name }));

        assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for a ${name.length}-character name`);
        const error = errorOf(itemsPostResponse);
        assert.strictEqual(typeof error, "string", "body.error is a string");
        assert.ok((error as string).length > 0, "body.error is not empty");
        assert.ok((error as string).includes("80"), `body.error names the 80-character limit: ${error}`);

        const after = await listItems(client);
        assert.deepStrictEqual(after.filter((item) => item.name === name), [], "no item with the refused name is stored");
        assert.deepStrictEqual(
            after.filter((item) => item.id > maxId(before) && item.name.startsWith(name.slice(0, 80))),
            [],
            "no item made from the refused name (e.g. cut to 80 characters) is stored",
        );
    }
});

test("counts the length after trimming surrounding whitespace", async () => {
    const client = new SkyrampClient();
    const accepted = runName("c", 80);
    const refused = runName("c", 81);

    const acceptedResponse = await postItem(client, JSON.stringify({ name: "  " + accepted + "   " }));
    assert.strictEqual(acceptedResponse.statusCode, 201, "80 characters inside surrounding spaces are accepted");
    assert.strictEqual(getResponseValue(acceptedResponse, "name"), accepted, "returned name is trimmed");
    const id = Number(getResponseValue(acceptedResponse, "id"));
    const stored = (await listItems(client)).filter((item) => item.id === id);
    assert.strictEqual(stored.length, 1, `GET /api/items lists the item with id ${id}`);
    assert.strictEqual(stored[0].name, accepted, "stored name is exactly the 80 characters, without whitespace");

    const before = await listItems(client);
    const refusedResponse = await postItem(client, JSON.stringify({ name: " " + refused + " " }));
    assert.strictEqual(refusedResponse.statusCode, 400, "81 characters inside surrounding spaces are refused");
    const after = await listItems(client);
    assert.deepStrictEqual(
        after.filter((item) => item.id > maxId(before) && item.name.includes(refused.slice(0, 80))),
        [],
        "no item made from the refused name is stored",
    );
});

test("still refuses missing, empty and whitespace-only names as required", async () => {
    const client = new SkyrampClient();

    for (const body of [JSON.stringify({ name: "" }), "{}", JSON.stringify({ name: " ".repeat(100) })]) {
        const before = await listItems(client);

        const itemsPostResponse = await postItem(client, body);

        assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${body.length > 20 ? "100 spaces" : body}`);
        assert.strictEqual(errorOf(itemsPostResponse), "name is required", "the existing required-name message");
        const after = await listItems(client);
        assert.deepStrictEqual(
            after.filter((item) => item.id > maxId(before) && item.name.trim() === ""),
            [],
            "no item with a blank name is stored",
        );
    }
});
