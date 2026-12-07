// Contract tests for POST /api/items: item names of up to 80 characters are
// accepted and stored; longer names are refused with 400 and not stored.
// Started from a Skyramp contract draft (skyramp generate contract rest
// http://localhost:3000/api/items --method POST --unique-field name).
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

// A name unique to this run, of exactly `length` characters (ASCII letters and digits).
function uniqueName(length: number): string {
    const prefix = "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const filler = "abcdefghijklmnopqrstuvwxyz";
    let name = prefix;
    while (name.length < length) name += filler[name.length % filler.length];
    return name.slice(0, length);
}

async function createItem(client: SkyrampClient, name: string) {
    const response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: authHeaders(),
    });
    return { statusCode: response.statusCode, body: JSON.parse(response.responseBody || "null") };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return JSON.parse(response.responseBody);
}

async function expectAcceptedAndStored(name: string, expectedStoredName = name) {
    const client = new SkyrampClient();
    const created = await createItem(client, name);
    assert.strictEqual(created.statusCode, 201, `status code for a name of ${name.length} characters`);
    assert.strictEqual(created.body.name, expectedStoredName, "created item name");
    assert.strictEqual(created.body.name.length, expectedStoredName.length, "created item name length");
    assert.strictEqual(typeof created.body.id, "number", "created item id");

    const items = await listItems(client);
    const stored = items.find((item) => item.id === created.body.id);
    assert.ok(stored, `item ${created.body.id} is listed by GET /api/items`);
    assert.strictEqual(stored.name, expectedStoredName, "stored item name");
}

async function expectRefusedAndNotStored(name: string) {
    const client = new SkyrampClient();
    const before = await listItems(client);
    const created = await createItem(client, name);
    assert.strictEqual(created.statusCode, 400, `status code for a name of ${name.length} characters`);
    assert.strictEqual(typeof created.body.error, "string", "error message");
    assert.match(created.body.error, /80 characters/, "error names the 80-character limit");

    const after = await listItems(client);
    assert.strictEqual(after.filter((item) => item.name === name).length, 0, "no item stored with the refused name");
    assert.strictEqual(before.filter((item) => item.name === name).length, 0, "no item had the refused name before");
}

test.describe("POST /api/items name length limit", () => {
    test("accepts and stores a name of exactly 80 characters", async () => {
        await expectAcceptedAndStored(uniqueName(80));
    });

    for (const length of [9, 40, 79]) {
        test(`accepts and stores a name of ${length} characters`, async () => {
            await expectAcceptedAndStored(uniqueName(length));
        });
    }

    test("accepts and stores a one-character name", async () => {
        await expectAcceptedAndStored("W");
    });

    test("accepts and stores a six-character name", async () => {
        await expectAcceptedAndStored(uniqueName(6));
    });

    test("refuses a name of 81 characters with 400 and does not store it", async () => {
        await expectRefusedAndNotStored(uniqueName(81));
    });

    test("refuses a name of 500 characters with 400 and does not store it", async () => {
        await expectRefusedAndNotStored(uniqueName(500));
    });

    test("trims surrounding spaces before applying the limit to an 80-character name", async () => {
        const name = uniqueName(80);
        await expectAcceptedAndStored("  " + name + "  ", name);
    });
});
