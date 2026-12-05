// Started from a Skyramp v1.3.56 contract draft for GET /api/items/count, then
// extended to the PR's requirements for the count endpoint and the routes beside it.

// Import of required libraries
import { test } from "@playwright/test";
import assert from "assert";
const { SkyrampClient, getBaseUrl, getResponseValue, uniqueSuffix } = require("@skyramp/skyramp");

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The item routes have no delete, so the items these tests create stay in the app;
// their names start with this prefix so they can be found.
const NAME_PREFIX = "testbot-count-probe";

// Tests in this file read the shared item count and then change it: run them one at a time.
test.describe.configure({ mode: "serial" });

function authHeaders(): Record<string, string> {
  // Definition of authentication header
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function getCount(client: any, cookies?: Record<string, string>) {
  // Execute Request
  const countGetResponse = await client.sendRequest({
    url: URL,
    path: "/api/items/count",
    method: "GET",
    headers: authHeaders(),
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  return countGetResponse;
}

async function listItems(client: any): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const listResponse = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  assert.strictEqual(listResponse.statusCode, 200, "GET /api/items status code");
  const items = JSON.parse(listResponse.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items returns an array");
  return items;
}

async function createItem(client: any, name: string) {
  const createResponse = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  assert.strictEqual(createResponse.statusCode, 201, "POST /api/items status code");
  const created = JSON.parse(createResponse.responseBody);
  assert.strictEqual(created.name, name, "created item name");
  return created;
}

function countOf(response: any): number {
  const body = JSON.parse(response.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["count"], "body is an object with only the key count");
  assert.strictEqual(typeof body.count, "number", "count is a JSON number, not a string");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  return body.count;
}

test("count answers 200 JSON with an integer equal to the number of listed items", async () => {
  const client = new SkyrampClient();
  // Make sure the table is not empty, so a count stuck at 0 cannot pass.
  await createItem(client, uniqueSuffix(NAME_PREFIX));

  const countGetResponse = await getCount(client);
  const contentType = Object.entries(countGetResponse.responseHeaders || {}).find(
    ([key]) => key.toLowerCase() === "content-type"
  )?.[1];
  assert.match(String(contentType), /^application\/json/, "content-type is JSON");
  assert.strictEqual(getResponseValue(countGetResponse, "count") !== null, true, "count is present");
  const count = countOf(countGetResponse);
  const items = await listItems(client);
  assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
});

test("count goes up by exactly one for each created item", async () => {
  const client = new SkyrampClient();
  const names = [
    uniqueSuffix(NAME_PREFIX),
    uniqueSuffix(NAME_PREFIX),
    uniqueSuffix(`${NAME_PREFIX}-ünïcødé-名前`),
    uniqueSuffix(`${NAME_PREFIX}-${"x".repeat(5000)}`),
  ];
  for (const name of names) {
    const before = countOf(await getCount(client));
    const created = await createItem(client, name);
    const after = countOf(await getCount(client));
    assert.strictEqual(after, before + 1, `count after creating ${name.slice(0, 40)} is before + 1`);
    const items = await listItems(client);
    assert.ok(items.some((item) => item.id === created.id && item.name === name), "new item is listed");
    assert.strictEqual(after, items.length, "count still equals the length of GET /api/items");
  }
});

test("rejected creates leave the count unchanged", async () => {
  const client = new SkyrampClient();
  await createItem(client, uniqueSuffix(NAME_PREFIX));
  const before = countOf(await getCount(client));
  assert.ok(before > 0, "count is above 0 after seeding");

  const rejectedBodies = [{}, { name: "" }, { name: "   " }, { name: null }, { name: 42 }];
  for (const requestBody of rejectedBodies) {
    const createResponse = await client.sendRequest({
      url: URL,
      path: "/api/items",
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });
    assert.strictEqual(createResponse.statusCode, 400, `status for ${JSON.stringify(requestBody)}`);
    assert.deepStrictEqual(JSON.parse(createResponse.responseBody), { error: "name is required" });
    const after = countOf(await getCount(client));
    assert.strictEqual(after, before, `count unchanged after rejected ${JSON.stringify(requestBody)}`);
  }
});

test("count is readable without signing in, the same as when signed in", async () => {
  const client = new SkyrampClient();
  // Sign in as the seeded user to get the session cookie.
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD are set");
  const loginResponse = await fetch(`${URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email, password }).toString(),
    redirect: "manual",
  });
  assert.strictEqual(loginResponse.status, 303, "login status");
  assert.strictEqual(loginResponse.headers.get("location"), "/items", "login succeeded");
  const sessionMatch = /(?:^|,\s*)session=([^;]+)/.exec(loginResponse.headers.get("set-cookie") || "");
  assert.ok(sessionMatch, "login set the session cookie");

  // No cookie and no bearer token at all.
  const anonymous = await client.sendRequest({ url: URL, path: "/api/items/count", method: "GET", headers: {} });
  assert.strictEqual(anonymous.statusCode, 200, "anonymous status code");
  const anonymousCount = countOf(anonymous);

  const signedIn = await getCount(client, { session: decodeURIComponent(sessionMatch![1]) });
  assert.strictEqual(countOf(signedIn), anonymousCount, "same count with and without a session");
});

test("items list still returns every item as {id, name, created_at} ordered by id", async () => {
  const client = new SkyrampClient();
  const name = uniqueSuffix(NAME_PREFIX);
  const created = await createItem(client, name);
  const items = await listItems(client);
  for (const item of items) {
    assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"], "item fields");
  }
  const ids = items.map((item) => item.id);
  assert.deepStrictEqual(ids, [...ids].sort((a, b) => a - b), "ids ascending");
  const listed = items.find((item) => item.id === created.id);
  assert.deepStrictEqual(listed, created, "the new item is listed as created");
});
