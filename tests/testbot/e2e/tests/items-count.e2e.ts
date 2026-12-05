// Contract tests for GET /api/items/count and the item routes it sits beside.
// Started from a Skyramp integration draft (count -> create -> count -> list).
//
// The count is a total over the whole items table, so these tests compare it with
// GET /api/items as a whole. They run serially within this file. The app has no
// route to delete an item, so items made here stay behind; their names start
// with "count-" and end with a run-unique suffix.
import { test, expect } from "@playwright/test";
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { SkyrampClient, getBaseUrl, uniqueSuffix } = require("@skyramp/skyramp");

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

test.describe.configure({ mode: "serial" });

const client = new SkyrampClient();

async function getCount() {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });
  return { response, body: JSON.parse(response.responseBody) };
}

async function listItems(): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(response.responseBody);
}

async function createItem(name: string): Promise<Item> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
  });
  expect(response.statusCode, `POST /api/items ${JSON.stringify(name)} status`).toBe(201);
  const created = JSON.parse(response.responseBody);
  expect(created.name).toBe(name.trim());
  return created;
}

function header(response: { responseHeaders?: Record<string, string> }, name: string): string {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? String(headers[key]) : "";
}

test("count answers 200 with a JSON object whose count is a non-negative integer, without sign-in", async () => {
  // No cookie is sent: the client holds no session.
  const { response, body } = await getCount();
  expect(response.statusCode).toBe(200);
  expect(header(response, "content-type")).toContain("application/json");
  expect(Array.isArray(body)).toBe(false);
  expect(typeof body).toBe("object");
  expect(Object.prototype.hasOwnProperty.call(body, "count")).toBe(true);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
});

test("count route is not shadowed: it answers only the count, not the list or Not found", async () => {
  const { response, body } = await getCount();
  expect(response.statusCode).toBe(200);
  expect(Array.isArray(body)).toBe(false);
  expect(body.error).toBeUndefined();
  expect(Object.keys(body)).toEqual(["count"]);
});

test("count equals the number of items GET /api/items lists", async () => {
  const created = await createItem(uniqueSuffix("count-r2a"));
  const list = await listItems();
  const { response, body } = await getCount();
  expect(response.statusCode).toBe(200);
  expect(list.map((i) => i.id)).toContain(created.id);
  expect(body.count).toBe(list.length);
  expect(body.count).toBeGreaterThanOrEqual(1);
});

test("count still equals the listed number after items with padded and unicode names are added", async () => {
  const padded = await createItem(`  ${uniqueSuffix("count-padded")}  `);
  const unicode = await createItem(`${uniqueSuffix("count-ünï")} 😀`);
  const list = await listItems();
  const { response, body } = await getCount();
  expect(response.statusCode).toBe(200);
  const ids = list.map((i) => i.id);
  expect(ids).toContain(padded.id);
  expect(ids).toContain(unicode.id);
  expect(body.count).toBe(list.length);
});

test("a successful POST /api/items raises the count by exactly one", async () => {
  // Request Body
  const itemsPostRequestBody = `{
        "name": "count-r3a-x"
    }`;

  const before = await getCount();
  expect(before.response.statusCode).toBe(200);

  // Execute Request
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name: uniqueSuffix("count-r3a-x") },
  });
  expect(itemsPostResponse.statusCode).toBe(201);
  const created = JSON.parse(itemsPostResponse.responseBody);

  const after = await getCount();
  expect(after.response.statusCode).toBe(200);
  expect(after.body.count).toBe(before.body.count + 1);

  const list = await listItems();
  expect(list.map((i) => i.id)).toContain(created.id);
  expect(list.length).toBe(after.body.count);
});

test("two successive successful POSTs raise the count by one each", async () => {
  const c0 = (await getCount()).body.count;
  await createItem(uniqueSuffix("count-r3b-a"));
  const c1 = (await getCount()).body.count;
  await createItem(uniqueSuffix("count-r3b-b"));
  const c2 = (await getCount()).body.count;
  expect(c1).toBe(c0 + 1);
  expect(c2).toBe(c0 + 2);
});

test("a rejected POST /api/items leaves the count unchanged", async () => {
  const before = await getCount();
  expect(before.response.statusCode).toBe(200);
  for (const body of ["{}", '{"name":""}', '{"name":"   "}', '{"name":123}']) {
    const response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body,
    });
    expect(response.statusCode, `POST /api/items ${body} status`).toBe(400);
    expect(JSON.parse(response.responseBody), `POST /api/items ${body} body`).toEqual({ error: "name is required" });
  }
  const after = await getCount();
  expect(after.response.statusCode).toBe(200);
  expect(after.body.count).toBe(before.body.count);
});

test("GET /api/items still answers 200 with the items ordered by id", async () => {
  const created = await createItem(uniqueSuffix("count-r5a"));
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  expect(response.statusCode).toBe(200);
  expect(header(response, "content-type")).toContain("application/json");
  const list: Item[] = JSON.parse(response.responseBody);
  expect(Array.isArray(list)).toBe(true);
  for (const item of list) {
    expect(Object.keys(item).sort()).toEqual(["created_at", "id", "name"]);
  }
  const ids = list.map((i) => i.id);
  for (let i = 1; i < ids.length; i++) {
    expect(ids[i]).toBeGreaterThan(ids[i - 1]);
  }
  expect(list.find((i) => i.id === created.id)).toMatchObject({ id: created.id, name: created.name });
});
