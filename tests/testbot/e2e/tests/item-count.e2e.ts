// Contract tests for GET /api/items/count, started from a Skyramp-generated integration draft.
// The count must equal the number of items stored (as GET /api/items lists them), rise by one per
// accepted create, stay put on a refused create, and be readable with or without a session.
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Items have no delete route, so the records these tests create stay; they run one after another
// so their count deltas are not mixed with each other's creates.
test.describe.configure({ mode: "serial" });

type ItemRow = { id: number; name: string; created_at: string };

async function readCount(client: SkyrampClient, cookies?: { [name: string]: string }): Promise<number> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  const body = JSON.parse(response.responseBody as string);
  expect(typeof body.count, "count is a JSON number").toBe("number");
  return body.count;
}

async function createItem(client: SkyrampClient, base: string): Promise<ItemRow> {
  const name = uniqueSuffix(base);
  // Request Body
  const itemsPostRequestBody = `{
    "name": "${base}"
  }`;
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  expect(itemsPostResponse.statusCode, `POST /api/items ${name}`).toBe(201);
  const created = JSON.parse(itemsPostResponse.responseBody as string) as ItemRow;
  expect(created.name).toBe(name);
  return created;
}

test("count answers 200 with a JSON object holding an integer count", async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });

  expect(countGetResponse.statusCode).toBe(200);
  const contentType = Object.entries(countGetResponse.responseHeaders ?? {}).find(
    ([k]) => k.toLowerCase() === "content-type",
  )?.[1];
  expect(String(contentType)).toMatch(/^application\/json/);
  const body = JSON.parse(countGetResponse.responseBody as string);
  expect(body !== null && typeof body === "object" && !Array.isArray(body)).toBe(true);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
});

test("count equals the number of items GET /api/items lists", async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();
  const first = await createItem(client, "count-check");
  const second = await createItem(client, "count-check");

  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  expect(itemsGetResponse.statusCode).toBe(200);
  const items = JSON.parse(itemsGetResponse.responseBody as string) as ItemRow[];
  expect(Array.isArray(items)).toBe(true);
  expect(items.map((i) => i.id)).toEqual(expect.arrayContaining([first.id, second.id]));

  const count = await readCount(client);
  expect(count).toBe(items.length);
});

test("each accepted create raises the count by exactly one", async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();
  const c0 = await readCount(client);

  await createItem(client, "count-inc");
  const c1 = await readCount(client);
  const c2 = await readCount(client);
  expect(c1).toBe(c0 + 1);
  expect(c2).toBe(c1);

  await createItem(client, "count-inc");
  const c3 = await readCount(client);
  expect(c3).toBe(c1 + 1);
});

test("a refused create leaves the count unchanged", async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();
  const c0 = await readCount(client);

  for (const body of ["{}", '{"name":""}', '{"name":"   "}', '{"name":5}']) {
    const response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body,
    });
    expect(response.statusCode, `POST /api/items ${body}`).toBe(400);
    expect(JSON.parse(response.responseBody as string), `POST /api/items ${body}`).toEqual({
      error: "name is required",
    });
  }

  const c1 = await readCount(client);
  expect(c1).toBe(c0);
});

test("count is readable both without and with a session cookie", async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();
  // Sign in as the user the app seeds at startup; its login comes from the run's environment.
  const loginResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    body: JSON.stringify({
      email: process.env.SKYRAMP_UI_USERNAME,
      password: process.env.SKYRAMP_UI_PASSWORD,
    }),
  });
  const session = loginResponse.cookies?.session;
  expect(session, "sign-in returns a session cookie").toBeTruthy();

  const anonymous = await readCount(client);
  const signedIn = await readCount(client, { session: session as string });
  expect(signedIn).toBe(anonymous);
});
