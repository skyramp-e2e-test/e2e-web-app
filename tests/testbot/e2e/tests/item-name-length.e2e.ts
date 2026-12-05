// Started from a Skyramp integration draft (POST /api/items, then GET /api/items).
// POST /api/items refuses names longer than 80 characters (counted after trimming) and still accepts
// names of up to 80 characters; ordinary short names are still created and listed.
// The app has no route to delete items, so the items these tests create stay in the app.
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = process.env.SKYRAMP_TEST_SERVICE_URL_APP || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

const MISSING_NAME_ERROR = "name is required";

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

/** A name unique to this run, `prefix` + a random suffix, padded with "x" to exactly `length` characters. */
function uniqueName(prefix: string, length: number): string {
    const base = `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}-`;
    return base.padEnd(length, "x").slice(0, length);
}

async function postItem(client: SkyrampClient, name: string) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    return { status: response.statusCode, body: JSON.parse(response.responseBody) };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return JSON.parse(response.responseBody) as Item[];
}

function assertLengthRefusal(result: { status: number; body: { error?: unknown } }) {
    assert.strictEqual(result.status, 400, "status code");
    assert.strictEqual(typeof result.body.error, "string", "error is a string");
    assert.ok((result.body.error as string).length > 0, "error is not empty");
    assert.notStrictEqual(result.body.error, MISSING_NAME_ERROR, "error is the length error, not the missing-name error");
}

test.describe("POST /api/items item name length limit", () => {
    test("refuses a name of 81 characters with 400", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = "a".repeat(81);
        const result = await postItem(client, name);
        assertLengthRefusal(result);
    });

    test("accepts a name of exactly 80 characters and stores it as sent", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = uniqueName("b80", 80);
        assert.strictEqual(name.length, 80);

        const created = await postItem(client, name);
        assert.strictEqual(created.status, 201, "status code");
        assert.strictEqual(created.body.name, name);
        assert.strictEqual(created.body.name.length, 80);
        assert.strictEqual(typeof created.body.id, "number");

        const listed = (await listItems(client)).find((item) => item.id === created.body.id);
        assert.ok(listed, `item ${created.body.id} is listed`);
        assert.strictEqual(listed.name, name);
    });

    test("counts the trimmed name: 80 characters with surrounding spaces is accepted and stored trimmed", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = uniqueName("c80", 80);
        const padded = "   " + name + "   ";
        assert.strictEqual(padded.length, 86);

        const created = await postItem(client, padded);
        assert.strictEqual(created.status, 201, "status code");
        assert.strictEqual(created.body.name, name);
        assert.strictEqual(created.body.name.length, 80);

        const listed = (await listItems(client)).find((item) => item.id === created.body.id);
        assert.ok(listed, `item ${created.body.id} is listed`);
        assert.strictEqual(listed.name, name);
    });

    test("refuses an 81-character name padded with spaces with 400", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const result = await postItem(client, "  " + "d".repeat(81) + "  ");
        assertLengthRefusal(result);
    });

    test("stores nothing for a refused over-long name", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = uniqueName("e81", 81);
        assert.strictEqual(name.length, 81);

        const before = await listItems(client);
        const result = await postItem(client, name);
        assertLengthRefusal(result);

        const after = await listItems(client);
        assert.strictEqual(after.filter((item) => item.name === name).length, 0, "refused name is not stored");
        assert.strictEqual(after.filter((item) => item.name === name.slice(0, 80)).length, 0, "refused name is not stored truncated");
        // Only items created by other tests running at the same time may appear; none of them carry this name.
        const beforeIds = new Set(before.map((item) => item.id));
        const added = after.filter((item) => !beforeIds.has(item.id));
        assert.strictEqual(added.filter((item) => item.name.startsWith(name.slice(0, 20))).length, 0, "no item was added for this request");
    });

    test("refuses a 5000-character name with 400 and stores nothing", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = "f".repeat(5000);
        const result = await postItem(client, name);
        assertLengthRefusal(result);

        const after = await listItems(client);
        assert.strictEqual(after.filter((item) => item.name === name).length, 0, "refused name is not stored");
        assert.strictEqual(after.filter((item) => item.name === name.slice(0, 80)).length, 0, "refused name is not stored truncated");
    });

    test("still creates and lists an item with a short name", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = uniqueSuffix("Short item");

        const created = await postItem(client, name);
        assert.strictEqual(created.status, 201, "status code");
        assert.strictEqual(created.body.name, name);
        assert.strictEqual(typeof created.body.id, "number");
        assert.strictEqual(typeof created.body.created_at, "string");

        const listed = (await listItems(client)).find((item) => item.id === created.body.id);
        assert.ok(listed, `item ${created.body.id} is listed`);
        assert.strictEqual(listed.name, name);
    });
});
