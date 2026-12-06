// Contract tests for POST /api/items (EWA-9 AC1, AC2; R1), started from a Skyramp contract draft.
// The app has no route to delete an item: the items these tests make are named "testbot-items …" and are
// removed by .skyramp/cleanup/delete-test-items.sh.
import { test, SkyrampClient, getBaseUrl } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != '') {
    headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function postItem(client: SkyrampClient, body: string) {
  const response = await client.sendRequest({
    url: URL,
    path: '/api/items',
    method: 'POST',
    body,
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
  });
  return { status: response.statusCode, body: JSON.parse(response.responseBody || 'null') };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({ url: URL, path: '/api/items', method: 'GET', headers: authHeaders() });
  assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
  return JSON.parse(response.responseBody);
}

const maxId = (items: Item[]) => items.reduce((max, item) => Math.max(max, item.id), 0);

// Sends a body that has no usable name and checks it is refused with 400 and that no blank item was stored.
async function expectRefused(body: string) {
  const client = new SkyrampClient();
  const before = maxId(await listItems(client));

  const response = await postItem(client, body);

  assert.strictEqual(response.status, 400, `status code for ${body}`);
  assert.deepStrictEqual(response.body, { error: 'name is required' }, `error body for ${body}`);
  const blankAdded = (await listItems(client)).filter((item) => item.id > before && item.name.trim() === '');
  assert.deepStrictEqual(blankAdded, [], `items stored by ${body}`);
}

test('creates an item from a trimmed name and lists it unchanged', async () => {
  const client = new SkyrampClient();
  const name = `testbot-items Persist ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

  const created = await postItem(client, JSON.stringify({ name: `  ${name}  ` }));

  assert.strictEqual(created.status, 201, 'status code');
  assert.deepStrictEqual(Object.keys(created.body).sort(), ['created_at', 'id', 'name']);
  assert.strictEqual(typeof created.body.id, 'number', 'id is a number');
  assert.strictEqual(created.body.name, name, 'name is the sent name, trimmed');
  assert.ok(!Number.isNaN(Date.parse(created.body.created_at)), `created_at is a timestamp: ${created.body.created_at}`);

  const listed = (await listItems(client)).filter((item) => item.id === created.body.id);
  assert.deepStrictEqual(listed, [created.body], 'GET /api/items returns the created item unchanged');
});

test('refuses an empty name with 400 and stores nothing', async () => {
  await expectRefused(JSON.stringify({ name: '' }));
});

test('refuses a whitespace-only name with 400 and stores nothing', async () => {
  await expectRefused(JSON.stringify({ name: '   ' }));
});

test('refuses a body without a name with 400 and stores nothing', async () => {
  await expectRefused(JSON.stringify({}));
});

test('refuses a null name with 400 and stores nothing', async () => {
  await expectRefused(JSON.stringify({ name: null }));
});

test('refuses a numeric name with 400 and stores nothing', async () => {
  await expectRefused(JSON.stringify({ name: 123 }));
});
