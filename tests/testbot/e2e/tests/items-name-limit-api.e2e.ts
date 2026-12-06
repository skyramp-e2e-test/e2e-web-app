// Contract tests for POST /api/items and the item name limit (EWA-10 AC1, AC2).
// Started from a Skyramp contract draft for POST /api/items.
// The app has no route to delete an item: the items these tests make carry "tbnl-api-" in their name
// (or are the 41-emoji name) so they can be found and removed afterwards.
import assert from 'assert';
import { test, SkyrampClient, getBaseUrl } from '@skyramp/skyramp';
import { NAME_LIMIT, STATES_LIMIT, uniqueName } from '../support/item-names';

// URL for test requests
const URL = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');
const PREFIX = 'tbnl-api-';

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != '') {
    headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function postItem(name: string): Promise<{ status: number; body: any }> {
  const client = new SkyrampClient();
  const response = await client.sendRequest({
    url: URL,
    path: '/api/items',
    method: 'POST',
    body: JSON.stringify({ name }),
    headers: authHeaders(),
  });
  return { status: response.statusCode, body: JSON.parse(response.responseBody) };
}

async function listItems(): Promise<Item[]> {
  const client = new SkyrampClient();
  const response = await client.sendRequest({ url: URL, path: '/api/items', method: 'GET', headers: authHeaders() });
  assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
  return JSON.parse(response.responseBody);
}

async function expectRefusedAndNotStored(name: string, { statesLimit }: { statesLimit: boolean }) {
  const res = await postItem(name);
  assert.strictEqual(res.status, 400, `status code for a ${[...name].length}-character name`);
  assert.strictEqual(typeof res.body.error, 'string', 'error message');
  if (statesLimit) assert.match(res.body.error, STATES_LIMIT, 'error message states the 60-character limit');
  const stored = (await listItems()).filter((item) => item.name === name);
  assert.deepStrictEqual(stored, [], 'refused name is not in GET /api/items');
}

async function expectCreatedAndListed(sent: string, storedName: string) {
  const res = await postItem(sent);
  assert.strictEqual(res.status, 201, `status code for a ${[...storedName].length}-character name`);
  assert.strictEqual(res.body.name, storedName, 'created item name');
  assert.strictEqual(typeof res.body.id, 'number', 'created item id');
  const listed = (await listItems()).filter((item) => item.id === res.body.id);
  assert.deepStrictEqual(listed.map((item) => item.name), [storedName], 'created item in GET /api/items');
}

test.describe('POST /api/items name limit', () => {
  // EWA-10 AC1 (R1a): one character past the limit
  test('refuses a 61-character name with 400 and does not store it', async () => {
    await expectRefusedAndNotStored(uniqueName(PREFIX, 'r61', NAME_LIMIT + 1), { statesLimit: false });
  });

  // EWA-10 AC1 (R1b)
  test('states the 60-character limit in the refusal message', async () => {
    const res = await postItem(uniqueName(PREFIX, 'msg', NAME_LIMIT + 1));
    assert.strictEqual(res.status, 400, 'status code');
    assert.match(String(res.body.error), STATES_LIMIT, 'error message states the 60-character limit');
  });

  // EWA-10 AC1 (R1a): inside the range 61-80
  test('refuses an 80-character name with a message stating the limit', async () => {
    await expectRefusedAndNotStored(uniqueName(PREFIX, 'r80', 80), { statesLimit: true });
  });

  // EWA-10 AC1 (R1c)
  test('refuses 81- and 500-character names with a message stating the limit', async () => {
    await expectRefusedAndNotStored(uniqueName(PREFIX, 'r81', 81), { statesLimit: true });
    await expectRefusedAndNotStored(uniqueName(PREFIX, 'r500', 500), { statesLimit: true });
  });

  // EWA-10 AC2 (R2a)
  test('accepts and lists a name of exactly 60 characters', async () => {
    const name = uniqueName(PREFIX, 'a60', NAME_LIMIT);
    await expectCreatedAndListed(name, name);
  });

  // EWA-10 AC2 (R2b)
  test('accepts and lists a short name', async () => {
    const name = `Item ${uniqueName(PREFIX, 'short', 30)}`;
    await expectCreatedAndListed(name, name);
  });

  // EWA-10 AC2 (R2c): the limit applies to the trimmed name
  test('accepts a 60-character name sent with surrounding spaces and stores it trimmed', async () => {
    const name = uniqueName(PREFIX, 'pad', NAME_LIMIT);
    await expectCreatedAndListed(`  ${name}  `, name);
  });

  // EWA-10 AC2 (R2d): 41 characters, 82 UTF-16 code units
  test('accepts and lists a 41-character emoji name', async () => {
    const name = '\u{1F600}'.repeat(41);
    await expectCreatedAndListed(name, name);
  });

  // EWA-10 AC2 (R2d): 60 characters, 90 UTF-16 code units
  test('accepts and lists a 60-character name of 30 emoji and 30 letters', async () => {
    const name = '\u{1F600}'.repeat(30) + uniqueName(PREFIX, 'emo', 30);
    assert.strictEqual([...name].length, 60, 'name is 60 characters');
    await expectCreatedAndListed(name, name);
  });
});
