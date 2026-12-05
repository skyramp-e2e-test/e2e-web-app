// Started from a Skyramp v1.3.56 contract test draft for POST /api/items.
// Checks the 80-character limit on item names (POST /api/items) and that ordinary creates still work.
import assert from 'assert';
import { test, SkyrampClient, getBaseUrl } from '@skyramp/skyramp';

// URL for test requests
const URL = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000');

const TOO_LONG_ERROR = 'name must be at most 80 characters';

type Item = { id: number; name: string; created_at: string };

// A prefix unique to this run and test, so parallel runs and reruns never match each other's items.
function uniquePrefix(tag: string): string {
  return `ilen-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-`;
}

// A name of exactly `length` characters that starts with `prefix`.
function nameOfLength(prefix: string, length: number): string {
  return prefix + 'x'.repeat(length - prefix.length);
}

// POST and GET /api/items need no sign-in.
function headers(extra: Record<string, string> = {}): Record<string, string> {
  return { ...extra };
}

async function postJson(client: SkyrampClient, body: unknown) {
  const res: any = await client.sendRequest({
    url: URL,
    path: '/api/items',
    method: 'POST',
    body: JSON.stringify(body),
    headers: headers({ 'Content-Type': 'application/json' }),
  });
  return { status: res.statusCode as number, body: JSON.parse(res.responseBody) };
}

async function postForm(client: SkyrampClient, name: string) {
  const res: any = await client.sendRequest({
    url: URL,
    path: '/api/items',
    method: 'POST',
    formParams: { name },
    headers: headers({ 'Content-Type': 'application/x-www-form-urlencoded' }),
  });
  return { status: res.statusCode as number, body: JSON.parse(res.responseBody) };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const res: any = await client.sendRequest({ url: URL, path: '/api/items', method: 'GET', headers: headers() });
  assert.strictEqual(res.statusCode, 200, 'GET /api/items status code');
  return JSON.parse(res.responseBody) as Item[];
}

async function itemsStartingWith(client: SkyrampClient, prefix: string): Promise<Item[]> {
  return (await listItems(client)).filter((item) => item.name.startsWith(prefix));
}

function assertCreated(res: { status: number; body: any }, expectedName: string) {
  assert.strictEqual(res.status, 201, 'status code');
  assert.strictEqual(typeof res.body.id, 'number', 'id is a number');
  assert.strictEqual(res.body.name, expectedName, 'created name');
  assert.strictEqual(typeof res.body.created_at, 'string', 'created_at is returned');
}

async function assertListed(client: SkyrampClient, id: number, name: string) {
  const listed = (await listItems(client)).filter((item) => item.id === id);
  assert.strictEqual(listed.length, 1, `item ${id} is listed once`);
  assert.strictEqual(listed[0].name, name, 'listed name');
}

test('81-character name is refused and not stored', async () => {
  const client = new SkyrampClient();
  const prefix = uniquePrefix('81');
  const name = nameOfLength(prefix, 81);
  assert.strictEqual(name.length, 81);

  const res = await postJson(client, { name });

  assert.strictEqual(res.status, 400, 'status code');
  assert.deepStrictEqual(res.body, { error: TOO_LONG_ERROR });
  assert.deepStrictEqual(await itemsStartingWith(client, prefix), [], 'no item stored with that name');
});

test('80-character name is accepted and listed', async () => {
  const client = new SkyrampClient();
  const name = nameOfLength(uniquePrefix('80'), 80);
  assert.strictEqual(name.length, 80);

  const res = await postJson(client, { name });

  assertCreated(res, name);
  assert.strictEqual(res.body.name.length, 80);
  await assertListed(client, res.body.id, name);
});

test('10000-character name is refused and not stored', async () => {
  const client = new SkyrampClient();
  const prefix = uniquePrefix('10k');
  const name = nameOfLength(prefix, 10000);
  assert.strictEqual(name.length, 10000);

  const res = await postJson(client, { name });

  assert.strictEqual(res.status, 400, 'status code');
  assert.deepStrictEqual(res.body, { error: TOO_LONG_ERROR });
  assert.deepStrictEqual(await itemsStartingWith(client, prefix), [], 'no item stored with that name');
});

test('80-character name with surrounding spaces is accepted and stored trimmed', async () => {
  const client = new SkyrampClient();
  const name = nameOfLength(uniquePrefix('pad'), 80);

  const res = await postJson(client, { name: '   ' + name + '   ' });

  assertCreated(res, name);
  assert.strictEqual(res.body.name.length, 80);
  await assertListed(client, res.body.id, name);
});

test('form-encoded 81-character name is refused and not stored', async () => {
  const client = new SkyrampClient();
  const prefix = uniquePrefix('f81');
  const name = nameOfLength(prefix, 81);

  const res = await postForm(client, name);

  assert.strictEqual(res.status, 400, 'status code');
  assert.deepStrictEqual(res.body, { error: TOO_LONG_ERROR });
  assert.deepStrictEqual(await itemsStartingWith(client, prefix), [], 'no item stored with that name');
});

test('form-encoded 80-character name is accepted', async () => {
  const client = new SkyrampClient();
  const name = nameOfLength(uniquePrefix('f80'), 80);

  const res = await postForm(client, name);

  assertCreated(res, name);
  await assertListed(client, res.body.id, name);
});

test('short name is still created and listed', async () => {
  const client = new SkyrampClient();
  const name = `Short item ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const res = await postJson(client, { name });

  assertCreated(res, name);
  await assertListed(client, res.body.id, name);
});
