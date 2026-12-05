// Item names are limited to 80 characters, counted after trimming (POST /api/items).
// Started from a Skyramp contract-test draft for POST /api/items.
import { expect } from "@playwright/test";
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

const NAME_LIMIT = 80;
const GRINNING_FACE = "\u{1F600}"; // outside the Basic Multilingual Plane: 2 UTF-16 code units

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

// A run-unique name of exactly `length` characters: a unique prefix padded with `fill`.
function uniqueName(length: number, fill = "a"): string {
  const prefix = `len${length}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-`;
  return (prefix + fill.repeat(length)).slice(0, length);
}

async function createItem(client: SkyrampClient, name: string) {
  return client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { ...authHeaders(), "Content-Type": "application/json" },
  });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.responseBody as string) as Item[];
}

function bodyOf(response: { responseBody?: string }) {
  return JSON.parse(response.responseBody as string);
}

// Accepted: 201 with the name stored as given, and listed by GET /api/items.
async function expectCreated(client: SkyrampClient, sent: string, stored: string) {
  const response = await createItem(client, sent);
  expect(response.statusCode).toBe(201);
  const body = bodyOf(response);
  expect(body.name).toBe(stored);
  expect(typeof body.id).toBe("number");
  const listed = (await listItems(client)).filter((item) => item.id === body.id);
  expect(listed).toHaveLength(1);
  expect(listed[0].name).toBe(stored);
  return body;
}

// Refused: 400 with the length error (not "name is required"), and nothing stored.
async function expectRefusedAsTooLong(client: SkyrampClient, sent: string, trimmed: string) {
  const response = await createItem(client, sent);
  expect(response.statusCode).toBe(400);
  const body = bodyOf(response);
  expect(typeof body.error).toBe("string");
  expect(body.error).toContain(String(NAME_LIMIT));
  expect(body.error).not.toBe("name is required");
  // Other tests may add items at the same time, so look for this request's name, not the list's length.
  const after = await listItems(client);
  expect(after.filter((item) => item.name === trimmed || item.name === sent)).toHaveLength(0);
}

test.describe("POST /api/items item name length limit", () => {
  test("a normal short name is still created", async () => {
    const client = new SkyrampClient();
    const name = uniqueSuffix("First item");
    const response = await createItem(client, name);
    expect(response.statusCode).toBe(201);
    expect(
      checkSchema(
        response,
        `{
          "created_at": "2026-12-05T10:00:00.000Z",
          "id": 7,
          "name": "First item 1234"
        }`
      )
    ).toBeTruthy();
    expect(getResponseValue(response, "name")).toBe(name);
    expect(typeof getResponseValue(response, "id")).toBe("number");
    expect(Number.isNaN(Date.parse(getResponseValue(response, "created_at")))).toBe(false);
    const id = getResponseValue(response, "id");
    const listed = (await listItems(client)).filter((item) => item.id === id);
    expect(listed).toHaveLength(1);
    expect(listed[0].name).toBe(name);
  });

  test("a name of exactly 80 characters is created unchanged", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(80);
    expect(name).toHaveLength(80);
    await expectCreated(client, name, name);
  });

  test("a name of 81 characters is refused with 400 and not stored", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(81);
    expect(name).toHaveLength(81);
    await expectRefusedAsTooLong(client, name, name);
  });

  test("an 80-character name padded with whitespace is created, stored trimmed", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(80);
    const sent = "   " + name + "   ";
    expect(sent).toHaveLength(86);
    await expectCreated(client, sent, name);
  });

  test("an 81-character name with interior spaces is refused even when padded", async () => {
    const client = new SkyrampClient();
    const name = (uniqueName(20) + " " + "word ".repeat(20)).slice(0, 80) + "x";
    expect(name).toHaveLength(81);
    expect(name).toContain(" ");
    expect(name.trim()).toBe(name);
    await expectRefusedAsTooLong(client, "  " + name + "  ", name);
  });

  test("a 10,000-character name is refused with 400, not a server error", async () => {
    const client = new SkyrampClient();
    const name = uniqueName(10000, "x");
    expect(name).toHaveLength(10000);
    await expectRefusedAsTooLong(client, name, name);
  });

  test("a name of 80 emoji (80 characters outside the BMP) is created unchanged", async () => {
    const client = new SkyrampClient();
    const name = GRINNING_FACE.repeat(80);
    expect([...name]).toHaveLength(80);
    await expectCreated(client, name, name);
  });

  test("a name of 81 emoji is refused with 400 and not stored", async () => {
    const client = new SkyrampClient();
    const name = GRINNING_FACE.repeat(81);
    expect([...name]).toHaveLength(81);
    await expectRefusedAsTooLong(client, name, name);
  });
});
