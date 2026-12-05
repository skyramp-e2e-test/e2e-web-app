// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// Checks GET /api/items/count beside the item list and create endpoints.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Each test reads the shared item count before and after its own creates, so the tests in this file run one at a time.
test.describe.configure({ mode: "serial" });

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

async function getItems(): Promise<Item[]> {
  const response = await client.sendRequest({ url: URL_localhost, path: "/api/items", method: "GET" });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  const body = JSON.parse(response.responseBody);
  expect(Array.isArray(body), "GET /api/items returns an array").toBe(true);
  return body;
}

async function sendCount(options: { path?: string; headers?: { [name: string]: string }; method?: string } = {}) {
  return client.sendRequest({
    url: URL_localhost,
    path: options.path ?? "/api/items/count",
    method: options.method ?? "GET",
    headers: options.headers,
  });
}

function contentType(response: { responseHeaders?: { [name: string]: string } }): string {
  const headers = response.responseHeaders ?? {};
  const key = Object.keys(headers).find((name) => name.toLowerCase() === "content-type");
  return key ? String(headers[key]) : "";
}

/** GET /api/items/count, asserting the contract: 200, JSON, a body {"count": <integer>}. */
async function getCount(headers?: { [name: string]: string }): Promise<number> {
  const response = await sendCount({ headers });
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  expect(contentType(response)).toContain("application/json");
  const body = JSON.parse(response.responseBody);
  expect(Array.isArray(body), "count body is an object, not the item list").toBe(false);
  expect(body).not.toHaveProperty("error");
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count, "count is a JSON number, not a string").toBe("number");
  expect(Number.isInteger(body.count), "count is an integer").toBe(true);
  return body.count;
}

async function createItem(name: string): Promise<Item> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe"
  }`;
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    headers: { "Content-Type": "application/json" },
    dataOverride: { name },
  });
  expect(response.statusCode, "POST /api/items status").toBe(201);
  const item = JSON.parse(response.responseBody);
  expect(item.name).toBe(name);
  return item;
}

test("count is a JSON integer equal to the length of the item list", async () => {
  test.setTimeout(30000);
  await createItem(uniqueSuffix("count-probe"));

  const items = await getItems();
  const count = await getCount();

  expect(count).toBe(items.length);
});

test("count rises by exactly one for each item created", async () => {
  test.setTimeout(30000);
  const c0 = await getCount();

  const first = await createItem(uniqueSuffix("count-probe"));
  expect(await getCount()).toBe(c0 + 1);

  const second = await createItem(uniqueSuffix("count-probe"));
  const c2 = await getCount();
  expect(c2).toBe(c0 + 2);

  const items = await getItems();
  expect(c2).toBe(items.length);
  const names = items.map((item) => item.name);
  expect(names).toContain(first.name);
  expect(names).toContain(second.name);
});

test("count rises by exactly ten after ten concurrent creates", async () => {
  test.setTimeout(30000);
  const c0 = await getCount();

  const names = Array.from({ length: 10 }, () => uniqueSuffix("count-probe"));
  await Promise.all(names.map((name) => createItem(name)));

  const count = await getCount();
  expect(count).toBe(c0 + 10);
  const items = await getItems();
  expect(count).toBe(items.length);
  const listed = new Set(items.map((item) => item.name));
  for (const name of names) expect(listed.has(name), `${name} is listed`).toBe(true);
});

test("a refused create leaves the count unchanged", async () => {
  test.setTimeout(30000);
  const c0 = await getCount();

  const refusedBodies = ['{"name":"   "}', "{}", '{"name":""}', '{"name":5}', '{"name":null}'];
  for (const body of refusedBodies) {
    const response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body,
      headers: { "Content-Type": "application/json" },
    });
    expect(response.statusCode, `POST /api/items ${body} status`).toBe(400);
    expect(JSON.parse(response.responseBody), `POST /api/items ${body} body`).toEqual({ error: "name is required" });
    expect(await getCount(), `count after refused ${body}`).toBe(c0);
  }
});

test("count is readable without signing in, signed in, and with a tampered session cookie", async () => {
  test.setTimeout(30000);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  expect(email, "SKYRAMP_UI_USERNAME is set").toBeTruthy();
  expect(password, "SKYRAMP_UI_PASSWORD is set").toBeTruthy();

  // Sign in through the form; the app answers 303 with a signed session cookie.
  const login = await fetch(`${URL_localhost}/login`, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email: email as string, password: password as string }).toString(),
  });
  expect(login.status, "POST /login status").toBe(303);
  const setCookie = login.headers.get("set-cookie") ?? "";
  const session = setCookie.match(/session=[^;]+/)?.[0];
  expect(session, "sign-in returned a session cookie").toBeTruthy();

  const anonymous = await getCount();
  const signedIn = await getCount({ Cookie: session as string });
  const tampered = await getCount({ Cookie: "session=s%3Atampered.xyz" });

  expect(signedIn).toBe(anonymous);
  expect(tampered).toBe(anonymous);
});

test("count is answered by the count route, also with a trailing slash or a query string", async () => {
  test.setTimeout(30000);
  const items = await getItems();
  const count = await getCount();
  expect(count).toBe(items.length);

  for (const path of ["/api/items/count/", "/api/items/count?x=1"]) {
    const response = await sendCount({ path });
    expect(response.statusCode, `GET ${path} status`).toBe(200);
    const body = JSON.parse(response.responseBody);
    expect(body, `GET ${path} body`).toEqual({ count });
  }

  const post = await sendCount({ method: "POST" });
  expect(post.statusCode, "POST /api/items/count status").toBe(404);
  expect(JSON.parse(post.responseBody)).toEqual({ error: "Not found" });
});

test("item list still returns items ordered by id beside the count route", async () => {
  test.setTimeout(30000);
  const first = await createItem(uniqueSuffix("list-probe"));
  const second = await createItem(uniqueSuffix("list-probe"));

  const items = await getItems();
  const listedFirst = items.find((item) => item.name === first.name);
  const listedSecond = items.find((item) => item.name === second.name);
  expect(listedFirst).toEqual({ id: first.id, name: first.name, created_at: first.created_at });
  expect(listedSecond).toEqual({ id: second.id, name: second.name, created_at: second.created_at });
  expect(second.id).toBeGreaterThan(first.id);
  expect(items.indexOf(listedSecond as Item)).toBeGreaterThan(items.indexOf(listedFirst as Item));

  const ids = items.map((item) => item.id);
  expect(ids).toEqual([...ids].sort((a, b) => a - b));
});
