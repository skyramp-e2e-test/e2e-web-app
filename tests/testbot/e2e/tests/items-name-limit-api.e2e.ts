// Contract tests for POST /api/items and the item-name length limit (EWA-10 AC1, AC2),
// started from a Skyramp contract draft for POST /api/items.
// The app has no route to delete items, so items these tests create stay in the app;
// every name starts with "tb-nl-" so they can be found.
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import { uniqueName } from "../item-names";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };
type SkyrampResponse = { statusCode: number; responseBody: string };

function authHeaders(): Record<string, string> {
  // Definition of authentication header
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN !== "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function postItem(client: SkyrampClient, body: unknown): Promise<SkyrampResponse> {
  return client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify(body),
    headers: authHeaders(),
  });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response: SkyrampResponse = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(response.responseBody) as Item[];
}

async function expectRefusedWithLimit(client: SkyrampClient, length: number): Promise<void> {
  const name = uniqueName(length);
  expect(name).toHaveLength(length);
  const response = await postItem(client, { name });
  expect.soft(response.statusCode, "status code").toBe(400);
  const body = JSON.parse(response.responseBody);
  expect.soft(typeof body.error, "error is a string").toBe("string");
  expect.soft(body.error, "error states the 60-character limit").toContain("60");
  const items = await listItems(client);
  expect(items.filter((item) => item.name === name), "no item stored with the refused name").toHaveLength(0);
}

test.describe("POST /api/items name length limit", () => {
  test("a 61-character name is refused with 400 and an error stating the 60 limit", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(61);
    expect(name).toHaveLength(61);

    const response = await postItem(client, { name });

    expect(response.statusCode, "status code").toBe(400);
    const body = JSON.parse(response.responseBody);
    expect(typeof body.error).toBe("string");
    expect(body.error).toContain("60");
  });

  test("a refused 61-character name is not stored and the item count is unchanged", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(61);
    const before = await listItems(client);

    const response = await postItem(client, { name });

    expect.soft(response.statusCode, "status code").toBe(400);
    expect.soft(JSON.parse(response.responseBody).error, "error states the 60-character limit").toContain("60");
    const after = await listItems(client);
    expect.soft(after.filter((item) => item.name === name), "no item stored with that name").toHaveLength(0);
    // Other tests may add items at the same time: count only the items not seen before that carry this name.
    const beforeIds = new Set(before.map((item) => item.id));
    const added = after.filter((item) => !beforeIds.has(item.id) && item.name === name);
    expect(added, "no new item from this request").toHaveLength(0);
  });

  test("an 81-character name is refused with 400 and an error stating the 60 limit", async () => {
    await expectRefusedWithLimit(new SkyrampClient(), 81);
  });

  test("a 70-character name is refused with 400 and is not stored", async () => {
    await expectRefusedWithLimit(new SkyrampClient(), 70);
  });

  test("a name of exactly 60 characters is created and listed", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(60);
    expect(name).toHaveLength(60);

    const response = await postItem(client, { name });

    expect(response.statusCode, "status code").toBe(201);
    const created = JSON.parse(response.responseBody) as Item;
    expect(typeof created.id).toBe("number");
    expect(created.name).toBe(name);
    expect(created.name).toHaveLength(60);
    const items = await listItems(client);
    expect(items.filter((item) => item.id === created.id)).toEqual([
      { id: created.id, name, created_at: created.created_at },
    ]);
  });

  test("a 60-character name with surrounding spaces is accepted and stored trimmed", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(60);

    const response = await postItem(client, { name: `  ${name}  ` });

    expect(response.statusCode, "status code").toBe(201);
    const created = JSON.parse(response.responseBody) as Item;
    expect(created.name).toBe(name);
    const items = await listItems(client);
    expect(items.find((item) => item.id === created.id)?.name).toBe(name);
  });

  test("a short ordinary name is still created and listed", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(32);

    const response = await postItem(client, { name });

    expect(response.statusCode, "status code").toBe(201);
    const created = JSON.parse(response.responseBody) as Item;
    expect(created.name).toBe(name);
    const items = await listItems(client);
    expect(items.find((item) => item.id === created.id)?.name).toBe(name);
  });
});
