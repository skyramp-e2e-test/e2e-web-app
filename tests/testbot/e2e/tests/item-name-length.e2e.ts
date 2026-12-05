// Started from a Skyramp v1.3.56 contract test draft for POST /api/items.
// Covers the 80-character item name limit (README "Item names") and that the
// create-item handler still treats ordinary and missing names as before.
//
// The app has no route to delete items, so the items these tests create stay
// in the app; each one has a run-unique name.

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

const TOO_LONG = { error: "name must be at most 80 characters" };

type Item = { id: number; name: string; created_at: string };
type Sent = { status: number; body: any };

// Invocation of Skyramp Client
const client = new SkyrampClient();

// Definition of authentication header
function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function postItem(requestBody: string): Promise<Sent> {
    const response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: requestBody,
        headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    return { status: response.statusCode, body: response.responseBody ? JSON.parse(response.responseBody) : undefined };
}

async function postName(name: unknown): Promise<Sent> {
    return postItem(JSON.stringify({ name }));
}

async function listItems(): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return JSON.parse(response.responseBody);
}

function withName(items: Item[], name: string): Item[] {
    return items.filter((item) => item.name === name);
}

// A run-unique name of exactly `length` characters: a unique token padded with `fill`.
function uniqueName(length: number, fill: string): string {
    const name = uniqueSuffix("n").padEnd(length, fill);
    assert.strictEqual(name.length, length);
    return name;
}

function assertCreated(sent: Sent, name: string): void {
    assert.strictEqual(sent.status, 201, `status code for a ${name.length}-character name`);
    assert.strictEqual(typeof sent.body.id, "number", "id");
    assert.strictEqual(sent.body.name, name, "name");
    assert.ok(!Number.isNaN(Date.parse(sent.body.created_at)), `created_at is a date: ${sent.body.created_at}`);
}

test.describe("POST /api/items item name length", () => {
    test("a name of 81 characters after trimming is refused and nothing is stored", async () => {
        const unique81 = uniqueName(81, "a");
        const refused: Array<[string, string]> = [
            ["a".repeat(81), "a".repeat(81)],
            ["a".repeat(40) + " " + "a".repeat(40), "a".repeat(40) + " " + "a".repeat(40)],
            ["  " + "a".repeat(81) + "  ", "a".repeat(81)],
            [unique81, unique81],
        ];
        for (const [sentName] of refused) {
            const sent = await postName(sentName);
            assert.strictEqual(sent.status, 400, `status code for ${JSON.stringify(sentName)}`);
            assert.deepStrictEqual(sent.body, TOO_LONG, `error for ${JSON.stringify(sentName)}`);
        }

        const items = await listItems();
        for (const [, trimmed] of refused) {
            assert.deepStrictEqual(withName(items, trimmed), [], `no item named ${JSON.stringify(trimmed)}`);
        }
        // Not even stored cut down to 80 characters.
        assert.deepStrictEqual(withName(items, unique81.slice(0, 80)), [], "no truncated item");
        assert.deepStrictEqual(items.filter((item) => item.name.startsWith(unique81.slice(0, 20))), [], "no item with the unique prefix");
    });

    test("a name of exactly 80 characters is accepted and 81 is refused", async () => {
        const name80 = uniqueName(80, "b");
        const name79 = uniqueName(79, "c");

        const created80 = await postName(name80);
        assertCreated(created80, name80);
        const created79 = await postName(name79);
        assertCreated(created79, name79);

        const refused81 = await postName(name80 + "z");
        assert.strictEqual(refused81.status, 400, "status code for 80 characters plus one");
        assert.deepStrictEqual(refused81.body, TOO_LONG, "error for 80 characters plus one");

        const items = await listItems();
        assert.deepStrictEqual(withName(items, name80), [created80.body], "the 80-character item, listed once");
        assert.deepStrictEqual(withName(items, name79), [created79.body], "the 79-character item, listed once");
        assert.deepStrictEqual(withName(items, name80 + "z"), [], "no 81-character item");
    });

    test("length is counted after trimming and the name is stored trimmed", async () => {
        const x = uniqueName(80, "d");
        const y = uniqueName(80, "e");

        const createdX = await postName("   " + x + "   ");
        assertCreated(createdX, x);
        const createdY = await postName("\t\n" + y + "\n ");
        assertCreated(createdY, y);

        const items = await listItems();
        assert.deepStrictEqual(withName(items, x), [createdX.body], "item X listed with the trimmed name");
        assert.deepStrictEqual(withName(items, y), [createdY.body], "item Y listed with the trimmed name");
    });

    test("a name of thousands of characters is refused like an 81-character one", async () => {
        const reference = await postName("a".repeat(81));
        const longName = "a".repeat(10000);
        const sent = await postName(longName);

        assert.strictEqual(sent.status, 400, "status code for a 10000-character name");
        assert.deepStrictEqual(sent.body, TOO_LONG, "error for a 10000-character name");
        assert.deepStrictEqual({ status: sent.status, body: sent.body }, { status: reference.status, body: reference.body }, "same answer as 81 characters");

        const items = await listItems();
        assert.deepStrictEqual(withName(items, longName), [], "no 10000-character item");
    });

    test("an ordinary short name is still created", async () => {
        const name = uniqueSuffix("Probe item");
        const sent = await postName(name);
        assertCreated(sent, name);
        assert.deepStrictEqual(Object.keys(sent.body).sort(), ["created_at", "id", "name"], "response fields");

        const items = await listItems();
        assert.deepStrictEqual(withName(items, name), [sent.body], "item listed");
    });
});
