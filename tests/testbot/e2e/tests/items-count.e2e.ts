// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items),
// then strengthened to the cases of PR "Add an item count endpoint" (GET /api/items/count).
import { expect } from '@playwright/test';
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// The count is one global number: the tests in this file read it before and after their own writes,
// so they run one after another.
test.describe.configure({ mode: 'serial' });

type Client = InstanceType<typeof SkyrampClient>;

async function readCount(client: Client, cookies?: { [name: string]: string }) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items/count',
    method: 'GET',
    ...(cookies ? { cookies } : {}),
  });
  return response;
}

async function countValue(client: Client): Promise<number> {
  const response = await readCount(client);
  expect(response.statusCode, 'GET /api/items/count status').toBe(200);
  const body = JSON.parse(response.responseBody);
  expect(typeof body.count, 'count is a JSON number').toBe('number');
  return body.count;
}

async function createItem(client: Client, prefix: string) {
  const name = uniqueSuffix(prefix);
  const response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    body: JSON.stringify({ name: prefix }),
    headers: { 'Content-Type': 'application/json' },
    dataOverride: { name },
  });
  expect(response.statusCode, 'POST /api/items status').toBe(201);
  const created = JSON.parse(response.responseBody);
  expect(created.name).toBe(name);
  return created;
}

test('count answers 200 with a JSON integer count', async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();

  const response = await readCount(client);

  expect(response.statusCode, 'status code').toBe(200);
  expect(response.responseHeaders['Content-Type']).toMatch(/^application\/json/);
  const body = JSON.parse(response.responseBody);
  expect(typeof body).toBe('object');
  expect(Array.isArray(body)).toBe(false);
  expect(Object.keys(body)).toEqual(['count']);
  expect(typeof body.count, 'count is a JSON number, not a string').toBe('number');
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
});

test('count equals the number of items the list returns', async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();
  const created = await createItem(client, 'count-check');

  const listResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'GET',
  });
  const count = await countValue(client);

  expect(listResponse.statusCode, 'GET /api/items status').toBe(200);
  const list = JSON.parse(listResponse.responseBody);
  expect(list.map((item: { id: number }) => item.id)).toContain(created.id);
  expect(count).toBe(list.length);
});

test('creating an item raises the count by exactly one each time', async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();

  const c0 = await countValue(client);
  await createItem(client, 'count-inc');
  expect(await countValue(client), 'count after the first create').toBe(c0 + 1);
  await createItem(client, 'count-inc');
  expect(await countValue(client), 'count after the second create').toBe(c0 + 2);
});

test('a rejected create leaves the count unchanged', async () => {
  test.setTimeout(30000);
  const client = new SkyrampClient();

  const c0 = await countValue(client);

  for (const body of [{}, { name: '   ' }]) {
    const rejected = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(rejected.statusCode, `POST /api/items ${JSON.stringify(body)} status`).toBe(400);
    expect(JSON.parse(rejected.responseBody)).toEqual({ error: 'name is required' });
  }

  expect(await countValue(client), 'count after two rejected creates').toBe(c0);
});

test('count is readable without signing in, the same as when signed in', async () => {
  test.setTimeout(30000);
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must hold the seeded test user sign-in');
  }
  const client = new SkyrampClient();

  const login = await client.sendRequest({
    url: URL_localhost,
    path: '/login',
    method: 'POST',
    formParams: { email, password },
  });
  expect(login.statusCode, 'POST /login status').toBe(303);
  expect(login.cookies.session, 'session cookie from sign-in').toBeTruthy();
  const me = await client.sendRequest({
    url: URL_localhost,
    path: '/api/me',
    method: 'GET',
    cookies: { session: login.cookies.session },
  });
  expect(me.statusCode, 'the session cookie signs the request in').toBe(200);

  const anonymous = await readCount(client);
  const signedIn = await readCount(client, { session: login.cookies.session });

  expect(anonymous.statusCode, 'status without a session').toBe(200);
  expect(signedIn.statusCode, 'status with a session').toBe(200);
  const anonymousBody = JSON.parse(anonymous.responseBody);
  expect(Number.isInteger(anonymousBody.count)).toBe(true);
  expect(JSON.parse(signedIn.responseBody)).toEqual(anonymousBody);
});
