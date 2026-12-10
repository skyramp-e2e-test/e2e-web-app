// Contract tests for POST /api/items: item names of up to 80 characters are
// accepted, longer ones are refused with 400 (PR "Limit item names to 80 characters").
// Started from a Skyramp contract-test draft for POST /api/items.
import { test, expect } from "@playwright/test";
import { SkyrampClient, getResponseValue } from "@skyramp/skyramp";

// The app's address. Defaults to where `npm start` serves it
// (src/config.js: port defaults to 3000).
const DEFAULT_BASE_URL = "http://localhost:3000";
const BASE_URL = process.env.SKYRAMP_TEST_BASE_URL || DEFAULT_BASE_URL;
const URL: string = BASE_URL;

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.SKYRAMP_TEST_TOKEN) {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

// A run-unique name of exactly `length` characters: a base36 run token, then `filler` repeated.
function uniqueName(length: number, filler: string): string {
  const token = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const fill = filler.repeat(Math.ceil(length / filler.length) + 1);
  return (token + fill).slice(0, length);
}

async function postItem(name: string) {
  const client = new SkyrampClient();
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: authHeaders(),
  });
  return response;
}

async function listItems(): Promise<Item[]> {
  const client = new SkyrampClient();
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.responseBody) as Item[];
}

// POSTs the name, checks 201 with exactly `expected` as the name, and checks GET /api/items lists it by id.
async function expectCreated(sent: string, expected: string = sent) {
  const response = await postItem(sent);
  expect(response.statusCode, `POST /api/items with a ${sent.length}-character name`).toBe(201);
  const id = getResponseValue(response, "id");
  expect(typeof id).toBe("number");
  expect(getResponseValue(response, "name")).toBe(expected);
  const stored = (await listItems()).find((item) => item.id === id);
  expect(stored?.name).toBe(expected);
}

// POSTs the name, checks 400 with an error naming the 80-character limit, and that nothing was stored.
async function expectRefusedTooLong(name: string) {
  const response = await postItem(name);
  expect(response.statusCode, `POST /api/items with a ${name.length}-character name`).toBe(400);
  const error = getResponseValue(response, "error");
  expect(typeof error).toBe("string");
  expect(error).toContain("80");
  const stored = (await listItems()).filter((item) => item.name === name);
  expect(stored).toHaveLength(0);
}

test.describe("POST /api/items name length limit", () => {
  test("accepts and stores a name of exactly 80 characters", async () => {
    const name = uniqueName(80, "a");
    expect(name).toHaveLength(80);
    await expectCreated(name);
  });

  test("refuses an 81-character name with 400 and stores nothing", async () => {
    const name = uniqueName(81, "b");
    expect(name).toHaveLength(81);
    await expectRefusedTooLong(name);
  });

  test("accepts ordinary names of 9 and 40 characters", async () => {
    const nine = uniqueName(9, "Notebook");
    const forty = uniqueName(40, "Ergonomic office chair with lumbar pad ");
    expect(nine).toHaveLength(9);
    expect(forty).toHaveLength(40);
    await expectCreated(nine);
    await expectCreated(forty);
  });

  test("still accepts short names of 1 and 8 characters", async () => {
    const eight = uniqueName(8, "s");
    expect(eight).toHaveLength(8);
    await expectCreated("x");
    await expectCreated(eight);
  });

  test("applies the limit after trimming surrounding spaces", async () => {
    const name = uniqueName(80, "t");
    await expectCreated("   " + name + "   ", name);
  });

  test("refuses a 1000-character name with 400 and stores nothing", async () => {
    const name = uniqueName(1000, "z");
    expect(name).toHaveLength(1000);
    await expectRefusedTooLong(name);
  });

  test("accepts and stores an 80-character name of accented letters exactly", async () => {
    const token = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    // Each run-token character becomes é or ü, so the name is all accented letters and still unique.
    const accented = [...token].map((c) => (parseInt(c, 36) % 2 ? "ü" : "é")).join("");
    const name = (accented + "é".repeat(80)).slice(0, 80);
    expect(name).toHaveLength(80);
    await expectCreated(name);
  });

  test("accepts names of 9, 50 and 80 characters", async () => {
    for (const length of [9, 50, 80]) {
      const name = uniqueName(length, "n");
      expect(name).toHaveLength(length);
      await expectCreated(name);
    }
  });
});
