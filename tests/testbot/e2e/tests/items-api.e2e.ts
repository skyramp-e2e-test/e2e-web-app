// Contract tests for POST /api/items and GET /api/items (EWA-9 AC1, EWA-9 AC2).
// Started from a Skyramp integration draft (POST /api/items then GET /api/items).
// The app has no delete route for items: what these tests create is removed by
// .skyramp/cleanup/remove-ewa9-items.sh (names starting "EWA9 ", and blank names).
import { test, expect, SkyrampClient, getBaseUrl, getValue, uniqueSuffix } from '@skyramp/skyramp';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function postItem(body: string, contentType = "application/json") {
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: body,
        headers: { ...authHeaders(), "Content-Type": contentType },
    });
}

async function listItems(): Promise<Item[]> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    expect(itemsGetResponse.statusCode).toBe(200);
    return JSON.parse(itemsGetResponse.responseBody) as Item[];
}

function maxId(items: Item[]): number {
    return items.reduce((m, i) => Math.max(m, i.id), 0);
}

// A refused request answers 400 {"error":"name is required"} (the answer the base gave) and
// stores nothing: no item newer than the ones listed before it has a blank name.
async function expectNameRefused(body: string, contentType = "application/json") {
    const before = await listItems();
    const response = await postItem(body, contentType);
    expect.soft(response.statusCode, `status for body ${JSON.stringify(body)}`).toBe(400);
    expect.soft(JSON.parse(response.responseBody), `body for ${JSON.stringify(body)}`).toEqual({ error: "name is required" });
    const after = await listItems();
    const added = after.filter((i) => i.id > maxId(before) && i.name.trim() === "");
    expect(added, `blank items stored after ${JSON.stringify(body)}`).toEqual([]);
    return response;
}

test.describe("POST /api/items", () => {
    test("a saved name is returned unchanged by a later GET /api/items", async () => {
        test.setTimeout(30000);
        const name = uniqueSuffix("EWA9 api");
        const itemsPostResponse = await postItem(JSON.stringify({ name }));
        expect(itemsPostResponse.statusCode).toBe(201);
        expect(getValue(itemsPostResponse, "name")).toBe(name);
        const id = getValue(itemsPostResponse, "id");

        const items = await listItems();
        const matches = items.filter((i) => i.id === id);
        expect(matches).toHaveLength(1);
        expect(matches[0].name).toBe(name);
        expect(items.filter((i) => i.name === name)).toHaveLength(1);
        // GET lists by id, so the newest item comes after every earlier one.
        expect(items.map((i) => i.id).filter((i) => i < id)).toEqual(
            items.slice(0, items.findIndex((i) => i.id === id)).map((i) => i.id)
        );
    });

    test("a valid name creates the item and answers 201 with it, the name trimmed", async () => {
        test.setTimeout(30000);
        const name = uniqueSuffix("EWA9 spec");
        const response = await postItem(JSON.stringify({ name: `  ${name}  ` }));
        expect(response.statusCode).toBe(201);
        const body = JSON.parse(response.responseBody);
        expect(Object.keys(body).sort()).toEqual(["created_at", "id", "name"]);
        expect(Number.isInteger(body.id)).toBe(true);
        expect(body.name).toBe(name);
        expect(Number.isNaN(Date.parse(body.created_at))).toBe(false);

        const stored = (await listItems()).filter((i) => i.id === body.id);
        expect(stored).toEqual([{ id: body.id, name, created_at: body.created_at }]);
    });

    test("an empty name is refused with 400 and nothing is stored", async () => {
        test.setTimeout(30000);
        await expectNameRefused(JSON.stringify({ name: "" }));
    });

    test("a whitespace-only name is refused with 400 and nothing is stored", async () => {
        test.setTimeout(30000);
        await expectNameRefused(JSON.stringify({ name: "   " }));
    });

    test("a null or non-string name is refused the same way as an empty name", async () => {
        test.setTimeout(30000);
        await test.step("null name", async () => {
            await expectNameRefused(JSON.stringify({ name: null }));
        });
        await test.step("numeric name", async () => {
            await expectNameRefused(JSON.stringify({ name: 123 }));
        });
    });

    test("a body with no name field is refused with 400 and nothing is stored", async () => {
        test.setTimeout(30000);
        await test.step("empty JSON object", async () => {
            await expectNameRefused(JSON.stringify({}));
        });
        await test.step("empty form body", async () => {
            await expectNameRefused("", "application/x-www-form-urlencoded");
        });
    });
});
