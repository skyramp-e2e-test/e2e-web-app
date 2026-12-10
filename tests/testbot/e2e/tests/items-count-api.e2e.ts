// Started from a Skyramp v1.3.56 integration draft (GET count, POST item, GET count, GET items),
// then fixed to run and strengthened to what GET /api/items/count must return.
import { test, expect } from "@playwright/test";
import { SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: it must give the address of the app under test`);
  return value;
}

// URL for test requests
const URL_APP = requireEnv("SKYRAMP_TEST_BASE_URL");

type Item = { id: number; name: string; created_at: string };
type Sent = { statusCode: number; body: string; headers: Record<string, string>; cookies: Record<string, string> };

// Invocation of Skyramp Client
const client = new SkyrampClient();

async function send(options: Parameters<SkyrampClient["sendRequest"]>[0]): Promise<Sent> {
  const response = (await client.sendRequest({ url: URL_APP, ...options })) as unknown as {
    statusCode: number;
    responseBody?: string;
    responseHeaders?: Record<string, string>;
    cookies?: Record<string, string>;
  };
  return {
    statusCode: response.statusCode,
    body: response.responseBody ?? "",
    headers: response.responseHeaders ?? {},
    cookies: response.cookies ?? {},
  };
}

function header(sent: Sent, name: string): string {
  const key = Object.keys(sent.headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? String(sent.headers[key]) : "";
}

async function getCount(cookies?: Record<string, string>): Promise<number> {
  const response = await send({ path: "/api/items/count", method: "GET", cookies });
  expect(response.statusCode).toBe(200);
  const body = JSON.parse(response.body);
  expect(typeof body.count).toBe("number");
  return body.count;
}

async function listItems(): Promise<Item[]> {
  const response = await send({ path: "/api/items", method: "GET" });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.body);
}

async function createItem(base: string): Promise<Item> {
  const name = uniqueSuffix(base);
  const response = await send({
    path: "/api/items",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  expect(response.statusCode).toBe(201);
  const item = JSON.parse(response.body) as Item;
  expect(item.name).toBe(name);
  return item;
}

// The app has no route to delete items, so the items these tests create stay in the table.
// Their names start with r2-, dup-, r3-, r3b- or r5- followed by a run-unique suffix.

test("count answers 200 with a JSON object holding only an integer count", async () => {
  const response = await send({ path: "/api/items/count", method: "GET" });
  expect(response.statusCode).toBe(200);
  expect(header(response, "content-type")).toMatch(/^application\/json/);
  const body = JSON.parse(response.body);
  expect(body !== null && typeof body === "object" && !Array.isArray(body)).toBe(true);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
});

test("count answers without sign-in and the same when signed in", async () => {
  const anonymous = await getCount();

  const login = await send({
    path: "/login",
    method: "POST",
    formParams: { email: requireEnv("SKYRAMP_UI_USERNAME"), password: requireEnv("SKYRAMP_UI_PASSWORD") },
  });
  const sessionCookie = login.cookies.session ?? (header(login, "set-cookie").match(/session=([^;]+)/) || [])[1];
  expect(sessionCookie, `sign-in answered ${login.statusCode} with no session cookie`).toBeTruthy();
  const me = await send({ path: "/api/me", method: "GET", cookies: { session: sessionCookie as string } });
  expect(me.statusCode).toBe(200);

  const signedIn = await getCount({ session: sessionCookie as string });
  expect(signedIn).toBe(anonymous);
});

test("count equals the number of items listed, with several items present", async () => {
  const created: Item[] = [];
  for (let i = 0; i < 3; i++) created.push(await createItem(`r2-${i}`));

  const items = await listItems();
  const count = await getCount();
  for (const item of created) expect(items.map((it) => it.id)).toContain(item.id);
  expect(count).toBe(items.length);
});

test("count counts rows, not distinct names, when items share a name", async () => {
  const c0 = await getCount();
  const name = uniqueSuffix("dup");
  for (let i = 0; i < 2; i++) {
    const response = await send({
      path: "/api/items",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    expect(response.statusCode).toBe(201);
  }

  const items = await listItems();
  const c1 = await getCount();
  expect(items.filter((it) => it.name === name)).toHaveLength(2);
  expect(c1).toBe(items.length);
  expect(c1).toBe(c0 + 2);
});

test("a successful POST /api/items raises the count by exactly one", async () => {
  // Execute Request
  const c0 = await getCount();
  const item = await createItem("r3");
  const c1 = await getCount();
  expect(c1).toBe(c0 + 1);

  const items = await listItems();
  expect(items).toHaveLength(c1);
  expect(items.find((it) => it.id === item.id)?.name).toBe(item.name);
});

test("each of several successive POSTs raises the count by one", async () => {
  const c0 = await getCount();
  for (let i = 1; i <= 3; i++) {
    await createItem(`r3b-${i}`);
    expect(await getCount()).toBe(c0 + i);
  }
});

test("a refused POST /api/items leaves the count unchanged", async () => {
  const c0 = await getCount();
  for (const body of [{}, { name: "" }, { name: "   " }, { name: 123 }]) {
    const response = await send({
      path: "/api/items",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(response.statusCode, `POST ${JSON.stringify(body)}`).toBe(400);
    expect(JSON.parse(response.body)).toEqual({ error: "name is required" });
  }
  expect(await getCount()).toBe(c0);
});

test("GET /api/items still lists every item in id order, including a new one", async () => {
  const item = await createItem("r5");
  const response = await send({ path: "/api/items", method: "GET" });
  expect(response.statusCode).toBe(200);
  const items = JSON.parse(response.body) as Item[];
  expect(Array.isArray(items)).toBe(true);
  const ids = items.map((it) => it.id);
  expect(ids).toEqual([...ids].sort((a, b) => a - b));
  const listed = items.find((it) => it.id === item.id);
  expect(listed).toEqual({ id: item.id, name: item.name, created_at: item.created_at });
});
