// POST /api/items: item names of up to 80 characters are accepted; longer names are refused with 400.
// Started from a Skyramp contract test draft for POST /api/items.
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");
const LIMIT = 80;

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN !== "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

/** A name unique to this run, exactly `length` characters long. */
function uniqueName(tag: string, length: number): string {
  const base = `${tag}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return base.length >= length ? base.slice(base.length - length) : base.padEnd(length, "a");
}

async function postItem(client: SkyrampClient, name: string) {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: authHeaders(),
  });
  return { status: response.statusCode, body: JSON.parse(response.responseBody || "null") };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.responseBody || "[]");
}

/** POSTs `sent`, expects it created as `stored`, and reads it back from GET /api/items. */
async function expectCreated(client: SkyrampClient, sent: string, stored: string) {
  const created = await postItem(client, sent);
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  expect(created.body.name).toBe(stored);
  expect(created.body.name).toHaveLength(stored.length);
  expect(typeof created.body.id).toBe("number");
  const listed = (await listItems(client)).filter((item) => item.id === created.body.id);
  expect(listed.map((item) => item.name)).toEqual([stored]);
}

/** POSTs `name`, expects the 400 length error, and checks nothing with that name was stored. */
async function expectRefused(client: SkyrampClient, name: string) {
  const refused = await postItem(client, name);
  expect(refused.status, JSON.stringify(refused.body)).toBe(400);
  expect(typeof refused.body.error).toBe("string");
  expect(refused.body.error).toContain(String(LIMIT));
  expect(refused.body.id).toBeUndefined();
  const listed = (await listItems(client)).filter((item) => item.name === name);
  expect(listed).toEqual([]);
}

test.describe("POST /api/items name length limit", () => {
  test("accepts and stores a name of exactly 80 characters", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("L80-", LIMIT);
    expect(name).toHaveLength(80);
    await expectCreated(client, name, name);
  });

  test("accepts a 9-character name", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("F1", 9);
    expect(name).toHaveLength(9);
    await expectCreated(client, name, name);
  });

  test("accepts a 40-character name", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("L40-", 40);
    expect(name).toHaveLength(40);
    await expectCreated(client, name, name);
  });

  test("accepts a 79-character name", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("L79-", 79);
    expect(name).toHaveLength(79);
    await expectCreated(client, name, name);
  });

  test("still accepts names of 1 and 8 characters", async () => {
    const client = new SkyrampClient();
    await expectCreated(client, "x", "x");
    const name = uniqueName("S", 8);
    expect(name).toHaveLength(8);
    await expectCreated(client, name, name);
  });

  test("refuses an 81-character name with 400 and stores nothing", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("L81-", 81);
    expect(name).toHaveLength(81);
    await expectRefused(client, name);
  });

  test("refuses a 1000-character name with 400 and stores nothing", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("L1000-", 1000);
    expect(name).toHaveLength(1000);
    await expectRefused(client, name);
  });

  test("measures the limit on the trimmed name: 80 characters wrapped in spaces is accepted", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("T80-", LIMIT);
    expect(name).toHaveLength(80);
    await expectCreated(client, `  ${name}  `, name);
  });
});
