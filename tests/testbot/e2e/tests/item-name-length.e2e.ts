// Started from a Skyramp v1.3.56 contract test draft for POST /api/items
// (skyramp generate contract rest http://localhost:3000/api/items --framework playwright
//  --language javascript --method POST --unique-field "name").
// POST /api/items accepts item names of up to 80 characters and refuses longer names with 400.

import { test, SkyrampClient, getResponseValue } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || process.env.SKYRAMP_TEST_BASE_URL || 'http://localhost:3000';

const NAME_LIMIT = 80;

type Item = { id: number; name: string; created_at: string };

// Definition of authentication header
function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN !== '') {
    headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

// A name unique to this run, padded with 'a' (or cut) to exactly `length` characters.
function uniqueName(tag: string, length: number): string {
  const base = `tb-${tag}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}-`;
  const name = base.length >= length ? base.slice(0, length) : base + 'a'.repeat(length - base.length);
  assert.strictEqual(name.length, length);
  return name;
}

async function postItem(client: SkyrampClient, name: string) {
  return client.sendRequest({
    url: URL,
    path: '/api/items',
    method: 'POST',
    body: JSON.stringify({ name }),
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
  });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL,
    path: '/api/items',
    method: 'GET',
    headers: authHeaders(),
  });
  assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
  return JSON.parse(response.responseBody) as Item[];
}

// Creates an item and checks it is answered with 201 and stored under exactly `expectedName`.
async function expectCreated(client: SkyrampClient, sent: string, expectedName: string = sent): Promise<number> {
  const response = await postItem(client, sent);
  assert.strictEqual(response.statusCode, 201, `status code for a ${sent.length}-character name: ${response.responseBody}`);
  const id = getResponseValue(response, 'id');
  assert.strictEqual(typeof id, 'number', 'id is a number');
  assert.strictEqual(getResponseValue(response, 'name'), expectedName, 'name in the response');
  assert.strictEqual((getResponseValue(response, 'name') as string).length, expectedName.length);
  const stored = (await listItems(client)).filter((item) => item.id === id);
  assert.deepStrictEqual(stored.map((item) => item.name), [expectedName], 'item listed by GET /api/items with that name');
  return id as number;
}

// Checks a name is refused with 400, an error naming the 80-character limit, and nothing stored under it.
async function expectRefused(client: SkyrampClient, sent: string) {
  const response = await postItem(client, sent);
  assert.strictEqual(response.statusCode, 400, `status code for a ${sent.length}-character name: ${response.responseBody}`);
  const error = getResponseValue(response, 'error');
  assert.strictEqual(typeof error, 'string', 'error is a string');
  assert.match(error as string, /\b80\b/, 'error names the 80-character limit');
  const stored = (await listItems(client)).filter((item) => item.name === sent.trim());
  assert.strictEqual(stored.length, 0, 'no item stored with the refused name');
}

test.describe('POST /api/items item name length', () => {
  test('accepts a name of exactly 80 characters and stores it unchanged', async () => {
    const client = new SkyrampClient();
    const name = uniqueName('L80', NAME_LIMIT);
    await expectCreated(client, name);
  });

  test('accepts names of 9, 40 and 79 characters', async () => {
    const client = new SkyrampClient();
    for (const length of [9, 40, 79]) {
      await expectCreated(client, uniqueName(`L${length}`, length));
    }
  });

  test('accepts a 1-character name', async () => {
    const client = new SkyrampClient();
    await expectCreated(client, 'x');
  });

  test('accepts an 11-character name', async () => {
    const client = new SkyrampClient();
    const name = `item-${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;
    assert.strictEqual(name.length, 11);
    await expectCreated(client, name);
  });

  test('refuses an 81-character name with 400 and stores nothing', async () => {
    const client = new SkyrampClient();
    await expectRefused(client, uniqueName('L81', NAME_LIMIT + 1));
  });

  test('refuses a 1000-character name with 400 and stores nothing', async () => {
    const client = new SkyrampClient();
    await expectRefused(client, uniqueName('L1000', 1000));
  });

  test('counts the length after trimming surrounding spaces: a padded 80-character name is stored trimmed', async () => {
    const client = new SkyrampClient();
    const name = uniqueName('T80', NAME_LIMIT);
    const sent = `   ${name}   `;
    assert.strictEqual(sent.length, 86);
    await expectCreated(client, sent, name);
  });

  test('stores the 80-character name and refuses the same name with one more character', async () => {
    const client = new SkyrampClient();
    const name80 = uniqueName('B80', NAME_LIMIT);
    const name81 = name80 + 'b';
    const id = await expectCreated(client, name80);
    await expectRefused(client, name81);
    // Of the two names sent (both start with name80), only the 80-character item is listed.
    const ours = (await listItems(client)).filter((item) => item.name.startsWith(name80));
    assert.deepStrictEqual(ours.map((item) => [item.id, item.name]), [[id, name80]]);
  });
});
