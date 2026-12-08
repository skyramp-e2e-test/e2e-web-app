// Started from a Skyramp v1.3.56 integration draft (POST /api/items, PATCH /api/items/{id}, GET /api/items).
// Covers EWA-14 AC1, AC2 and AC3.
// The app has no route that deletes items, so the items these tests create stay in the app;
// each name is made unique to the run with uniqueSuffix.
import { test } from "@playwright/test";
import assert from "assert";
const { SkyrampClient, getBaseUrl, getResponseValue, uniqueSuffix } = require("@skyramp/skyramp");

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

function parseBody(response: { responseBody?: string }) {
    return JSON.parse(response.responseBody || "null");
}

async function createItem(name: string): Promise<Item> {
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "create item status code");
    assert.notStrictEqual(getResponseValue(itemsPostResponse, "id"), null, "created item id");
    return parseBody(itemsPostResponse);
}

async function renameItem(id: string | number, body: string) {
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items/{items}",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
        pathParams: { items: String(id) },
    });
}

async function listItems(): Promise<Item[]> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "list items status code");
    return parseBody(itemsGetResponse);
}

async function readItem(id: number): Promise<Item | undefined> {
    return (await listItems()).find((item) => item.id === id);
}

async function missingNumericId(): Promise<number> {
    const ids = (await listItems()).map((item) => item.id);
    return Math.max(0, ...ids) + 100000;
}

test.describe("PATCH /api/items/:id", () => {
    test.describe.configure({ timeout: 30000 });

    // EWA-14 AC1
    test("PATCH with a new name answers 200 with id, new name and original created_at", async () => {
        const original = await createItem(uniqueSuffix("Original"));
        const newName = uniqueSuffix("Renamed");

        const itemsItemsPatchResponse = await renameItem(original.id, JSON.stringify({ name: newName }));

        assert.strictEqual(itemsItemsPatchResponse.statusCode, 200, "status code");
        const body = parseBody(itemsItemsPatchResponse);
        assert.deepStrictEqual(body, { id: original.id, name: newName, created_at: original.created_at });
    });

    // EWA-14 AC1
    test("GET after two PATCHes lists the latest name and other items as created", async () => {
        const itemA = await createItem(uniqueSuffix("A"));
        const itemB = await createItem(uniqueSuffix("B"));
        const firstName = uniqueSuffix("A renamed");

        const firstResponse = await renameItem(itemA.id, JSON.stringify({ name: firstName }));
        assert.strictEqual(firstResponse.statusCode, 200, "first rename status code");

        let items = await listItems();
        assert.deepStrictEqual(items.find((item) => item.id === itemA.id), { id: itemA.id, name: firstName, created_at: itemA.created_at });
        assert.strictEqual(items.filter((item) => item.name === itemA.name).length, 0, "old name is gone");
        assert.deepStrictEqual(items.find((item) => item.id === itemB.id), itemB, "other item unchanged");

        const secondName = uniqueSuffix("A second");
        const secondResponse = await renameItem(itemA.id, JSON.stringify({ name: secondName }));
        assert.strictEqual(secondResponse.statusCode, 200, "second rename status code");

        items = await listItems();
        assert.deepStrictEqual(items.find((item) => item.id === itemA.id), { id: itemA.id, name: secondName, created_at: itemA.created_at });
        assert.strictEqual(items.filter((item) => item.name === firstName).length, 0, "first new name is gone");
        assert.deepStrictEqual(items.find((item) => item.id === itemB.id), itemB, "other item still unchanged");
    });

    // EWA-14 AC2
    test("PATCH on an unused numeric id answers 404 Item not found", async () => {
        const ghostName = uniqueSuffix("Ghost");
        const before = await listItems();
        const missingId = Math.max(0, ...before.map((item) => item.id)) + 100000;

        const response = await renameItem(missingId, JSON.stringify({ name: ghostName }));

        assert.strictEqual(response.statusCode, 404, "status code");
        assert.deepStrictEqual(parseBody(response), { error: "Item not found" });
        const after = await listItems();
        assert.strictEqual(after.filter((item) => item.name === ghostName).length, 0, "no item takes the name");
        assert.strictEqual(after.filter((item) => item.id === missingId).length, 0, "no item gets the id");
    });

    // EWA-14 AC2
    for (const badId of ["abc", "1.5", "99999999999"]) {
        test(`PATCH on id ${badId} answers like an unused numeric id`, async () => {
            const name = uniqueSuffix("X");
            const missing = await renameItem(await missingNumericId(), JSON.stringify({ name }));
            assert.strictEqual(missing.statusCode, 404, "missing numeric id status code");

            const response = await renameItem(badId, JSON.stringify({ name }));

            assert.strictEqual(response.statusCode, missing.statusCode, `status code for id ${badId}`);
            assert.deepStrictEqual(parseBody(response), parseBody(missing), `error body for id ${badId}`);
            assert.strictEqual((await listItems()).filter((item) => item.name === name).length, 0, "no item takes the name");
        });
    }

    // EWA-14 AC3
    const unusableNames: Array<[string, string]> = [
        ["an empty name", JSON.stringify({ name: "" })],
        ["a name of spaces", JSON.stringify({ name: "   " })],
        ["a name of tabs and newlines", JSON.stringify({ name: "\t\n " })],
        ["a body without a name", JSON.stringify({})],
        ["a null name", JSON.stringify({ name: null })],
        ["a numeric name", JSON.stringify({ name: 123 })],
    ];
    for (const [label, body] of unusableNames) {
        test(`PATCH with ${label} answers 400 and GET shows the name unchanged`, async () => {
            const original = await createItem(uniqueSuffix("Keep"));

            const response = await renameItem(original.id, body);

            assert.strictEqual(response.statusCode, 400, "status code");
            assert.strictEqual(typeof parseBody(response)?.error, "string", "JSON error body");
            assert.deepStrictEqual(await readItem(original.id), original, "item keeps its name");
        });
    }

    // Names sent to PATCH are stripped of surrounding spaces as POST /api/items does
    test("PATCH strips spaces around the new name as POST does", async () => {
        const original = await createItem(uniqueSuffix("Trim"));
        const trimmed = uniqueSuffix("Trimmed");

        const response = await renameItem(original.id, JSON.stringify({ name: `  ${trimmed}  ` }));

        assert.strictEqual(response.statusCode, 200, "status code");
        assert.strictEqual(parseBody(response).name, trimmed, "returned name");
        assert.strictEqual((await readItem(original.id))?.name, trimmed, "stored name");
    });
});
