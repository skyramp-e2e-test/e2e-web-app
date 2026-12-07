// Contract tests for the 80-character limit on item names (POST /api/items).
// Started from a Skyramp contract-test draft; the client and request code are Skyramp's.
import { test, expect } from "@playwright/test";
import { SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from "@skyramp/skyramp";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000");

const LIMIT_ERROR = "name must be at most 80 characters";

type Item = { id: number; name: string; created_at: string };

// /api/items needs no authentication (src/app.js), so requests carry no credentials.
function headers(): Record<string, string> {
  return { "Content-Type": "application/json" };
}

async function postItem(client: SkyrampClient, name: string) {
  return client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: headers(),
  });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: headers() });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(response.responseBody);
}

// Posts a name, checks the 201 response carries the expected stored name, and reads it back from the list.
async function expectCreated(client: SkyrampClient, sent: string, stored: string) {
  const response = await postItem(client, sent);
  expect(response.statusCode, `POST status for a ${sent.length}-character name: ${response.responseBody}`).toBe(201);
  const expectedBody = JSON.stringify({ id: 7, name: stored, created_at: "2026-12-07T00:00:00.000Z" });
  expect(checkSchema(response, expectedBody), "schema should match").toBe(true);
  const id = getResponseValue(response, "id");
  expect(typeof id).toBe("number");
  expect(getResponseValue(response, "name")).toBe(stored);
  const listed = (await listItems(client)).find((item) => item.id === id);
  expect(listed?.name).toBe(stored);
}

async function expectRefused(client: SkyrampClient, name: string) {
  const response = await postItem(client, name);
  expect(response.statusCode, "POST status").toBe(400);
  expect(getResponseValue(response, "error")).toBe(LIMIT_ERROR);
}

test.describe("POST /api/items name length limit", () => {
  test("accepts a name of exactly 80 characters and one of 79", async () => {
    const client = new SkyrampClient();
    await expectCreated(client, "a".repeat(80), "a".repeat(80));
    await expectCreated(client, "a".repeat(79), "a".repeat(79));
  });

  test("refuses names of 81 and 500 characters with 400", async () => {
    const client = new SkyrampClient();
    await expectRefused(client, "a".repeat(81));
    await expectRefused(client, "a".repeat(500));
  });

  test("accepts ordinary names of 9 and 40 characters", async () => {
    const client = new SkyrampClient();
    await expectCreated(client, "Groceries", "Groceries");
    await expectCreated(client, "a".repeat(40), "a".repeat(40));
  });

  test("accepts a short name such as Apple", async () => {
    const client = new SkyrampClient();
    await expectCreated(client, "Apple", "Apple");
  });

  test("applies the limit to the trimmed name", async () => {
    const client = new SkyrampClient();
    await expectCreated(client, "   " + "a".repeat(80) + "   ", "a".repeat(80));
    await expectRefused(client, "  " + "a".repeat(81) + "  ");
  });

  test("stores nothing when an over-long name is refused", async () => {
    const client = new SkyrampClient();
    const name = "b".repeat(81);
    await expectRefused(client, name);
    // Other tests may add items in parallel, so the list is checked for the refused name rather than by its length.
    const after = await listItems(client);
    expect(after.filter((item) => item.name === name)).toEqual([]);
  });
});
