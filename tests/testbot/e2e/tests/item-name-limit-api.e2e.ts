// Contract tests for POST /api/items and the item-name limit of EWA-10 (AC1, AC2).
// Started from a Skyramp contract draft (skyramp generate contract rest .../api/items --method POST).
// The app has no route to delete an item, so items made here stay; all start with "ewa10-"
// (.skyramp/cleanup/ewa10-items.sh removes them).
import { test, expect, SkyrampClient, getBaseUrl, getResponseValue } from "@skyramp/skyramp";
import { NAME_LIMIT, uniqueItemName } from "../support/item-names";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

// GET and POST /api/items need no sign-in (src/app.js), so no Authorization header is sent.
function jsonHeaders(): Record<string, string> {
  return { "Content-Type": "application/json" };
}

async function postItem(client: SkyrampClient, name: string) {
  return client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: jsonHeaders(),
  });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: jsonHeaders() });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(response.responseBody as string) as Item[];
}

/** POSTs a name past the limit and checks it is refused with a message stating 60, and nothing is stored. */
async function expectRefused(client: SkyrampClient, name: string) {
  const response = await postItem(client, name);
  expect(response.statusCode, "status code").toBe(400);
  const error = getResponseValue(response, "error");
  expect(typeof error, "error is a message").toBe("string");
  expect(error, "the message states the limit").toContain(String(NAME_LIMIT));
  expect(error, "the message does not state 80 as the limit").not.toContain("80");
  const stored = (await listItems(client)).filter((item) => item.name === name);
  expect(stored, "no item with that name is stored").toEqual([]);
}

/** POSTs a name within the limit and checks it is created as `expected` and listed by GET /api/items. */
async function expectAdded(client: SkyrampClient, sent: string, expected: string) {
  const response = await postItem(client, sent);
  expect(response.statusCode, "status code").toBe(201);
  const id = getResponseValue(response, "id");
  expect(typeof id, "id is a number").toBe("number");
  expect(getResponseValue(response, "name"), "returned name").toBe(expected);
  const listed = (await listItems(client)).filter((item) => item.id === id);
  expect(listed.map((item) => item.name), "GET /api/items lists it with that name").toEqual([expected]);
}

test.describe("POST /api/items item-name limit", () => {
  test("refuses a 61-character name with 400 stating the 60 limit and stores nothing", async () => {
    const client = new SkyrampClient();
    await expectRefused(client, uniqueItemName("api61", 61));
  });

  test("refuses a 70-character name with 400 stating the 60 limit and stores nothing", async () => {
    const client = new SkyrampClient();
    await expectRefused(client, uniqueItemName("api70", 70));
  });

  test("refuses an 81-character name with a message stating 60, not 80", async () => {
    const client = new SkyrampClient();
    await expectRefused(client, uniqueItemName("api81", 81));
  });

  test("adds a name of exactly 60 characters", async () => {
    const client = new SkyrampClient();
    const name = uniqueItemName("api60", 60);
    expect(name).toHaveLength(60);
    await expectAdded(client, name, name);
  });

  test("adds a short ordinary name", async () => {
    const client = new SkyrampClient();
    const name = uniqueItemName("milk", 30);
    await expectAdded(client, name, name);
  });

  test("adds a 60-character name sent with surrounding spaces, trimmed", async () => {
    const client = new SkyrampClient();
    const name = uniqueItemName("trim60", 60);
    await expectAdded(client, `   ${name}   `, name);
  });
});
