// Started from a Skyramp v1.3.56 integration draft (GET count, POST item, GET count, GET items)
// and extended to check GET /api/items/count against the item list and POST /api/items.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count checks compare before/after values, so this file's tests must not interleave.
test.describe.configure({ mode: "serial" });

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  // Definition of authentication header
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function sendCountRequest(client: SkyrampClient) {
  // Execute Request
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: authHeaders(),
  });
  return countGetResponse;
}

async function getCount(client: SkyrampClient): Promise<number> {
  const response = await sendCountRequest(client);
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  const body = JSON.parse(response.responseBody as string);
  expect(typeof body.count, "count is a JSON number").toBe("number");
  return body.count;
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  // Execute Request
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(itemsGetResponse.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(itemsGetResponse.responseBody as string);
}

async function postItem(client: SkyrampClient, name: unknown) {
  // Request Body
  const itemsPostRequestBody = JSON.stringify({ name });

  // Execute Request
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    headers: { ...authHeaders(), "Content-Type": "application/json" },
  });
  return itemsPostResponse;
}

async function createItem(client: SkyrampClient, base: string): Promise<Item> {
  const name = uniqueSuffix(base);
  const response = await postItem(client, name);
  expect(response.statusCode, `POST /api/items ${name} status`).toBe(201);
  const created = JSON.parse(response.responseBody as string);
  expect(created.name).toBe(name);
  return created;
}

test("count endpoint answers 200 with a JSON object holding an integer count", async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();

  const response = await sendCountRequest(client);

  expect(response.statusCode).toBe(200);
  const contentType = Object.entries(response.responseHeaders ?? {}).find(
    ([key]) => key.toLowerCase() === "content-type",
  )?.[1];
  expect(String(contentType)).toContain("application/json");
  const body = JSON.parse(response.responseBody as string);
  expect(Array.isArray(body)).toBe(false);
  expect(typeof body).toBe("object");
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
});

test("count route answers the count object, not the item list or a 404", async () => {
  const client = new SkyrampClient();

  const response = await sendCountRequest(client);

  expect(response.statusCode).toBe(200);
  const body = JSON.parse(response.responseBody as string);
  expect(Array.isArray(body)).toBe(false);
  expect(body).not.toHaveProperty("error");
  expect(Object.keys(body)).toEqual(["count"]);
});

test("count equals the number of items listed, read in either order", async () => {
  const client = new SkyrampClient();
  await createItem(client, "count-r2a-1");
  await createItem(client, "count-r2a-2");

  // List first, then count. Polled so a concurrent writer elsewhere cannot fail a correct count.
  await expect
    .poll(async () => {
      const list = await listItems(client);
      const count = await getCount(client);
      return count - list.length;
    }, { message: "count minus list length (list read first)" })
    .toBe(0);

  // Count first, then list.
  await expect
    .poll(async () => {
      const count = await getCount(client);
      const list = await listItems(client);
      return count - list.length;
    }, { message: "count minus list length (count read first)" })
    .toBe(0);
});

test("count equals the listed items including the item just created", async () => {
  const client = new SkyrampClient();
  const created = await createItem(client, "count-case");

  const list = await listItems(client);
  const count = await getCount(client);

  expect(list.map((item) => item.id)).toContain(created.id);
  expect(count).toBe(list.length);
});

test("a successful POST grows the count by exactly one", async () => {
  const client = new SkyrampClient();
  const before = await getCount(client);

  const created = await createItem(client, "count-r3a");

  const after = await getCount(client);
  expect(after).toBe(before + 1);
  const list = await listItems(client);
  expect(list.length).toBe(after);
  expect(list.map((item) => item.name)).toContain(created.name);
});

test("a POST whose name is trimmed before saving still grows the count by exactly one", async () => {
  const client = new SkyrampClient();
  const before = await getCount(client);
  const name = uniqueSuffix("count-r3b");

  const response = await postItem(client, `   ${name}   `);

  expect(response.statusCode).toBe(201);
  expect(JSON.parse(response.responseBody as string).name).toBe(name);
  const after = await getCount(client);
  expect(after).toBe(before + 1);
});

test("two successful POSTs in a row grow the count by exactly two", async () => {
  const client = new SkyrampClient();
  const before = await getCount(client);

  await createItem(client, "count-r3c-1");
  await createItem(client, "count-r3c-2");

  const after = await getCount(client);
  expect(after).toBe(before + 2);
});

test("a refused POST does not change the count", async () => {
  const client = new SkyrampClient();
  const before = await getCount(client);

  const refusedBodies: Array<Record<string, unknown>> = [{}, { name: "" }, { name: "   " }, { name: 123 }, { name: null }];
  for (const requestBody of refusedBodies) {
    const response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify(requestBody),
      headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    expect(response.statusCode, `POST ${JSON.stringify(requestBody)} status`).toBe(400);
    expect(JSON.parse(response.responseBody as string), `POST ${JSON.stringify(requestBody)} body`).toEqual({
      error: "name is required",
    });
  }

  const after = await getCount(client);
  expect(after).toBe(before);
});
