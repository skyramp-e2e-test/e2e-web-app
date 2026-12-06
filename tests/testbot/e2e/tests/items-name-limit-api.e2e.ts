// Contract tests for the item name limit on POST /api/items (EWA-10 AC1, AC2).
// Started from a Skyramp contract draft for POST /api/items.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { uniqueItemName } from "../support/item-names";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");
const NAME_LIMIT = 60;

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  // Definition of authentication header
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function postItem(client: SkyrampClient, name: string) {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: authHeaders(),
  });
  const raw = (response as unknown as { responseBody?: string }).responseBody ?? "";
  return { status: response.statusCode, body: raw ? JSON.parse(raw) : undefined };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode).toBe(200);
  return JSON.parse((response as unknown as { responseBody: string }).responseBody);
}

async function expectRefused(client: SkyrampClient, name: string) {
  const res = await postItem(client, name);
  expect(res.status, `POST of a ${name.length}-character name`).toBe(400);
  expect(typeof res.body?.error).toBe("string");
  return res;
}

async function expectNotStored(client: SkyrampClient, name: string) {
  const items = await listItems(client);
  expect(items.filter((item) => item.name === name.trim())).toEqual([]);
}

async function expectAddedAndListed(client: SkyrampClient, sent: string, stored: string) {
  const res = await postItem(client, sent);
  expect(res.status, `POST of a ${sent.length}-character name`).toBe(201);
  expect(typeof res.body.id).toBe("number");
  expect(res.body.name).toBe(stored);
  expect(typeof res.body.created_at).toBe("string");
  const listed = (await listItems(client)).filter((item) => item.id === res.body.id);
  expect(listed).toEqual([{ id: res.body.id, name: stored, created_at: res.body.created_at }]);
}

// EWA-10 AC1: one past the limit
test("a name of 61 characters is refused with 400", async () => {
  const client = new SkyrampClient();
  await expectRefused(client, uniqueItemName(NAME_LIMIT + 1, "a"));
});

// EWA-10 AC1: inside the 61-80 band the change lets through
test("a name of 80 characters is refused with 400 and not stored", async () => {
  const client = new SkyrampClient();
  const name = uniqueItemName(80, "a");
  await expectRefused(client, name);
  await expectNotStored(client, name);
});

// EWA-10 AC1: the message states the limit. 81 characters is over both 60 and 80, so the message is reached either way.
test("the refusal message for an over-limit name states the 60-character limit", async () => {
  const client = new SkyrampClient();
  const res = await expectRefused(client, uniqueItemName(81, "m"));
  expect(res.body.error).toContain(String(NAME_LIMIT));
  // No other limit is named: 60 is the only number in the message.
  expect(res.body.error.match(/\d+/g)).toEqual([String(NAME_LIMIT)]);
});

// EWA-10 AC1: a refused name leaves nothing behind
test("a refused 61-character name is not stored", async () => {
  const client = new SkyrampClient();
  const name = uniqueItemName(NAME_LIMIT + 1, "s");
  const res = await postItem(client, name);
  await expectNotStored(client, name);
  expect(res.status).toBe(400);
});

// EWA-10 AC1: far over the limit
test("names of 81 and 1000 characters are refused with 400 and not stored", async () => {
  const client = new SkyrampClient();
  for (const length of [81, 1000]) {
    const name = uniqueItemName(length, "f");
    await expectRefused(client, name);
    await expectNotStored(client, name);
  }
});

// EWA-10 AC2: exactly at the limit
test("a name of exactly 60 characters is added and listed", async () => {
  const client = new SkyrampClient();
  const name = uniqueItemName(NAME_LIMIT, "e");
  expect(name).toHaveLength(60);
  await expectAddedAndListed(client, name, name);
});

// EWA-10 AC2: short names
test("short names of 1 and 20 characters are added and listed", async () => {
  const client = new SkyrampClient();
  await expectAddedAndListed(client, "z", "z");
  const name = uniqueItemName(20, "s");
  await expectAddedAndListed(client, name, name);
});

// The limit counts the name after trimming surrounding whitespace.
test("a 60-character name padded with whitespace is accepted and stored trimmed", async () => {
  const client = new SkyrampClient();
  const name = uniqueItemName(NAME_LIMIT, "w");
  const padded = " ".repeat(30) + name + " ".repeat(30);
  expect(padded).toHaveLength(120);
  await expectAddedAndListed(client, padded, name);
});

// EWA-10 AC1 after trimming: a 61-character name with padding is still over the limit
test("a 61-character name padded with whitespace is refused and not stored", async () => {
  const client = new SkyrampClient();
  const name = uniqueItemName(NAME_LIMIT + 1, "p");
  await expectRefused(client, "  " + name + "  ");
  await expectNotStored(client, name);
});
