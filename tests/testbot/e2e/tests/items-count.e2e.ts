// Started from a Skyramp v1.3.56 integration draft (GET count, POST item, GET count, GET items),
// then strengthened to the item count endpoint's requirements.
//
// The app has no DELETE route for items, so the items these tests create stay in the table.
// Their names start with "count-r2-" or "count-r3-" and end with a run-unique suffix.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The tests compare whole-table counts before and after their own writes, so they run one at a time.
test.describe.configure({ mode: "serial" });

type Response = {
  statusCode: number;
  responseBody: string;
  responseHeaders?: { [name: string]: string };
};

function authHeaders(): { [name: string]: string } {
  // Definition of authentication header
  const headers: { [name: string]: string } = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

function header(response: Response, name: string): string | undefined {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : String(headers[key]);
}

async function getCount(client: SkyrampClient): Promise<number> {
  const countGetResponse = (await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: authHeaders(),
  })) as unknown as Response;
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const body = JSON.parse(countGetResponse.responseBody);
  assert.ok(Number.isInteger(body.count), `count is an integer: ${countGetResponse.responseBody}`);
  return body.count;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const itemsGetResponse = (await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  })) as unknown as Response;
  assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
  const items = JSON.parse(itemsGetResponse.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items answers a list");
  return items;
}

async function createItem(client: SkyrampClient, base: string): Promise<{ id: number; name: string }> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "${base}"
  }`;
  const name = uniqueSuffix(base);
  const itemsPostResponse = (await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    headers: authHeaders(),
    dataOverride: { name },
  })) as unknown as Response;
  assert.strictEqual(itemsPostResponse.statusCode, 201, `status code: ${itemsPostResponse.responseBody}`);
  const created = JSON.parse(itemsPostResponse.responseBody);
  assert.strictEqual(created.name, name, "created item keeps the name sent");
  return created;
}

test("count answers 200 with a JSON object holding a non-negative integer count", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  for (const variant of [
    { path: "/api/items/count" },
    { path: "/api/items/count", queryParams: { x: "1" } },
    { path: "/api/items/count/" },
  ]) {
    const countGetResponse = (await client.sendRequest({
      url: URL_localhost,
      path: variant.path,
      method: "GET",
      headers: authHeaders(),
      ...(variant.queryParams ? { queryParams: variant.queryParams } : {}),
    })) as unknown as Response;
    const label = `${variant.path}${variant.queryParams ? "?x=1" : ""}`;

    assert.strictEqual(countGetResponse.statusCode, 200, `status code for ${label}`);
    assert.match(header(countGetResponse, "content-type") || "", /^application\/json/, `content-type for ${label}`);
    assert.match(countGetResponse.responseBody, /^\{"count":[0-9]+\}$/, `body for ${label}`);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], `only key is count for ${label}`);
    assert.strictEqual(typeof body.count, "number", `count is a JSON number for ${label}`);
    assert.ok(Number.isInteger(body.count) && body.count >= 0, `count is a non-negative integer for ${label}`);
  }
});

test("count equals the number of items the list returns", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const created = await createItem(client, "count-r2");

  const items = await listItems(client);
  const count = await getCount(client);

  assert.ok(items.some((item) => item.id === created.id && item.name === created.name), "list holds the item just created");
  assert.strictEqual(count, items.length, "count equals GET /api/items length");
});

test("a successful create grows the count by exactly one", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  // One create: +1
  const c0 = await getCount(client);
  const created = await createItem(client, "count-r3");
  const c1 = await getCount(client);
  assert.strictEqual(c1, c0 + 1, "count after one create");
  const itemsAfterOne = await listItems(client);
  assert.ok(itemsAfterOne.some((item) => item.id === created.id), "list holds the item just created");
  assert.strictEqual(c1, itemsAfterOne.length, "count still equals GET /api/items length");

  // Two more creates: +2 (rules out a cached or constant count)
  await createItem(client, "count-r3");
  await createItem(client, "count-r3");
  const c2 = await getCount(client);
  assert.strictEqual(c2, c1 + 2, "count after two more creates");

  // Ten concurrent creates: +10
  const batch = await Promise.all(Array.from({ length: 10 }, () => createItem(client, "count-r3")));
  assert.strictEqual(new Set(batch.map((item) => item.id)).size, 10, "ten distinct items created");
  const c3 = await getCount(client);
  assert.strictEqual(c3, c2 + 10, "count after ten concurrent creates");
  const itemsAfterBatch = await listItems(client);
  assert.strictEqual(c3, itemsAfterBatch.length, "count still equals GET /api/items length after the batch");
});

test("a refused create leaves the count unchanged", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const c0 = await getCount(client);

  for (const body of ["{}", '{"name":""}', '{"name":"   "}', '{"name":null}', '{"name":123}']) {
    const itemsPostResponse = (await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body,
      headers: { ...authHeaders(), "Content-Type": "application/json" },
    })) as unknown as Response;
    assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${body}`);
    assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: "name is required" }, `error for ${body}`);
  }

  const c1 = await getCount(client);
  assert.strictEqual(c1, c0, "count after refused creates");
});
