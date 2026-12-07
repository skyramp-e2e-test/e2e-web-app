// Started from a Skyramp integration draft (skyramp generate integration rest, playwright/javascript)
// and fitted to EWA-10: POST /api/items limits item names to 60 characters (counted after trimming).
// The items API has no delete route, so the items these tests create stay in the app; each name is
// unique to the run and starts with "e10-".

import { test, SkyrampClient, getBaseUrl } from '@skyramp/skyramp';
import assert from 'assert';
import { itemNameOfLength } from '../item-names';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_BASE_URL', 'http://localhost:3000');

// Definition of authentication header
function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != '') {
        headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function postItem(client: SkyrampClient, name: string) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: JSON.stringify({ name }),
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    });
    return { status: response.statusCode, body: JSON.parse(response.responseBody) };
}

async function listItems(client: SkyrampClient): Promise<{ id: number; name: string; created_at: string }[]> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    return JSON.parse(response.responseBody);
}

function namesIn(items: { name: string }[]) {
    return items.map((item) => item.name);
}

// A refusal: 400 with a JSON body whose error is a non-empty string.
function assertRefused(res: { status: number; body: { error?: unknown; id?: unknown } }, label: string) {
    assert.strictEqual(res.status, 400, `${label}: status code`);
    assert.strictEqual(typeof res.body.error, 'string', `${label}: body.error is a string`);
    assert.ok((res.body.error as string).length > 0, `${label}: body.error is not empty`);
    assert.strictEqual(res.body.id, undefined, `${label}: no item id returned`);
}

async function assertAddedAndListed(client: SkyrampClient, sent: string, expectedName: string) {
    const res = await postItem(client, sent);
    assert.strictEqual(res.status, 201, 'status code');
    assert.strictEqual(typeof res.body.id, 'number', 'id is a number');
    assert.strictEqual(res.body.name, expectedName, 'returned name');
    assert.strictEqual(res.body.name.length, expectedName.length, 'returned name length');
    assert.ok(!Number.isNaN(Date.parse(res.body.created_at)), 'created_at is a timestamp');
    const listed = (await listItems(client)).filter((item) => item.id === res.body.id);
    assert.strictEqual(listed.length, 1, 'the created item is listed once');
    assert.strictEqual(listed[0].name, expectedName, 'listed name');
}

test.describe('POST /api/items item name limit (EWA-10)', () => {
    test('refuses a 61-character name with 400 and stores nothing', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = itemNameOfLength(61);
        const res = await postItem(client, name);
        assertRefused(res, '61 characters');
        assert.ok(!namesIn(await listItems(client)).includes(name), '61-character name is not stored');
    });

    test('refuses 70- and 80-character names with 400 and stores neither', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name70 = itemNameOfLength(70);
        const name80 = itemNameOfLength(80);
        const res70 = await postItem(client, name70);
        const res80 = await postItem(client, name80);
        const names = namesIn(await listItems(client));
        assertRefused(res70, '70 characters');
        assertRefused(res80, '80 characters');
        assert.ok(!names.includes(name70), '70-character name is not stored');
        assert.ok(!names.includes(name80), '80-character name is not stored');
    });

    test('refuses 81- and 500-character names with 400 and stores neither', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name81 = itemNameOfLength(81);
        const name500 = itemNameOfLength(500);
        const res81 = await postItem(client, name81);
        const res500 = await postItem(client, name500);
        const names = namesIn(await listItems(client));
        assertRefused(res81, '81 characters');
        assertRefused(res500, '500 characters');
        assert.ok(!names.includes(name81), '81-character name is not stored');
        assert.ok(!names.includes(name500), '500-character name is not stored');
    });

    test('refusal message states the 60-character limit', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        // 81 characters: refused under any limit up to 80, so the message is the length refusal.
        const res = await postItem(client, itemNameOfLength(81));
        assert.strictEqual(res.status, 400, 'status code');
        assert.match(res.body.error, /\b60\b/, 'error states the limit of 60');
        assert.doesNotMatch(res.body.error, /\b80\b/, 'error does not state a limit of 80');
    });

    test('judges length after trimming: 61 characters inside spaces are refused', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = itemNameOfLength(61);
        const res = await postItem(client, `  ${name}  `);
        assertRefused(res, 'padded 61 characters');
        const names = namesIn(await listItems(client));
        assert.ok(!names.includes(name), 'trimmed name is not stored');
        assert.ok(!names.includes(`  ${name}  `), 'padded name is not stored');
    });

    test('adds a 60-character name and lists it', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = itemNameOfLength(60);
        await assertAddedAndListed(client, name, name);
    });

    test('adds a short name and lists it', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = itemNameOfLength(25);
        await assertAddedAndListed(client, name, name);
    });

    test('adds a 60-character name inside spaces and stores it trimmed', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const name = itemNameOfLength(60);
        await assertAddedAndListed(client, `   ${name}   `, name);
    });
});
