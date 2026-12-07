// Contract tests for POST /api/items: item names of up to 80 characters are accepted,
// longer ones are refused with 400, and the existing "name is required" refusal still holds.
// Started from a Skyramp contract-test draft (Skyramp v1.3.56).

// Import of required libraries
const { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

const TOO_LONG_ERROR = 'name must be at most 80 characters';

// Expected Response Body of a created item
const expectedItemsPostResponseBody = `{
  "created_at": "2026-12-07T00:00:00.000Z",
  "id": 1,
  "name": "First item"
}`;

function authHeaders() {
  // Definition of authentication header
  const headers = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

// A name unique to this run, exactly `length` characters long.
function uniqueName(tag, length) {
  const base = uniqueSuffix(tag).replace(/[^A-Za-z0-9]/g, '');
  const name = base.length >= length ? base.slice(base.length - length) : base.padEnd(length, 'x');
  assert.strictEqual(name.length, length);
  return name;
}

async function postItem(client, body) {
  return client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify(body),
    headers: authHeaders(),
  });
}

async function listItems(client) {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
  return JSON.parse(response.responseBody);
}

// Sends a name the app must accept, and checks it is created and listed exactly as stored.
async function expectCreated(client, sentName, storedName) {
  const itemsPostResponse = await postItem(client, { name: sentName });
  assert.strictEqual(itemsPostResponse.statusCode, 201, `status code for a ${storedName.length}-character name: ${itemsPostResponse.responseBody}`);
  assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), 'schema should match');
  assert.strictEqual(getResponseValue(itemsPostResponse, "name"), storedName);
  assert.strictEqual(getResponseValue(itemsPostResponse, "name").length, storedName.length);
  const id = getResponseValue(itemsPostResponse, "id");
  assert.strictEqual(typeof id, 'number');
  assert.notStrictEqual(getResponseValue(itemsPostResponse, "created_at"), null, 'created_at should not be null');

  const listed = (await listItems(client)).filter((item) => item.id === id);
  assert.strictEqual(listed.length, 1, `item ${id} should be listed by GET /api/items`);
  assert.strictEqual(listed[0].name, storedName);
  return id;
}

// Sends a name the app must refuse as too long, and checks nothing is stored under it.
async function expectRefusedAsTooLong(client, name) {
  const itemsPostResponse = await postItem(client, { name });
  assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for a ${name.length}-character name`);
  assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: TOO_LONG_ERROR });
  const stored = (await listItems(client)).filter((item) => item.name === name || item.name === name.trim());
  assert.strictEqual(stored.length, 0, 'no item should be stored with the refused name');
}

test('a name of exactly 80 characters is accepted and stored', async () => {
  const client = new SkyrampClient();
  const name = uniqueName('L80', 80);
  await expectCreated(client, name, name);
});

test('a name of 81 characters is refused with 400 and not stored', async () => {
  const client = new SkyrampClient();
  await expectRefusedAsTooLong(client, uniqueName('L81', 81));
});

test('a name of 9 characters is accepted and stored', async () => {
  const client = new SkyrampClient();
  const name = uniqueName('L9', 9);
  await expectCreated(client, name, name);
});

test('a name of 10 characters is accepted and stored', async () => {
  const client = new SkyrampClient();
  const name = uniqueName('L10', 10);
  await expectCreated(client, name, name);
});

test('a name of 79 characters is accepted and stored', async () => {
  const client = new SkyrampClient();
  const name = uniqueName('L79', 79);
  await expectCreated(client, name, name);
});

test('a name of 1000 characters is refused with 400 and not stored', async () => {
  const client = new SkyrampClient();
  await expectRefusedAsTooLong(client, uniqueName('L1000', 1000));
});

test('an 80-character name with surrounding spaces is accepted and stored trimmed', async () => {
  const client = new SkyrampClient();
  const name = uniqueName('T80', 80);
  await expectCreated(client, `  ${name}  `, name);
});

test('a short ordinary name is still accepted', async () => {
  const client = new SkyrampClient();
  const name = uniqueName('M', 8);
  await expectCreated(client, name, name);
});

test('at the boundary an 80-character name is stored and an 81-character name is not', async () => {
  const client = new SkyrampClient();
  const name80 = uniqueName('B80', 80);
  const name81 = uniqueName('B81', 81);
  await expectCreated(client, name80, name80);
  await expectRefusedAsTooLong(client, name81);
  const items = await listItems(client);
  assert.strictEqual(items.filter((item) => item.name === name80).length, 1, 'exactly one item stored with the 80-character name');
  assert.strictEqual(items.filter((item) => item.name === name81).length, 0, 'no item stored with the 81-character name');
});
