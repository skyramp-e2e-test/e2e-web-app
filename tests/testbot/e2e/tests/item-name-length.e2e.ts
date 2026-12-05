// Started from a Skyramp v1.3.56 integration draft (POST /api/items, then GET /api/items).
// Item names: up to 80 characters are accepted (after trimming), longer ones refused with 400,
// missing/empty/non-string names refused with 400 'name is required'.
//
// The app has no route that deletes an item, so the items these tests create stay in the
// items table (names below: runs of a single letter, "abcdefghi" and "Pen").

import { test, SkyrampClient, getBaseUrl } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

// Invocation of Skyramp Client
const client = new SkyrampClient();

// Definition of authentication header
function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function postItem(body: unknown) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify(body),
        headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    const parsed = response.responseBody ? JSON.parse(response.responseBody) : undefined;
    return { status: response.statusCode as number, body: parsed };
}

async function listItems(): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    return JSON.parse(response.responseBody) as Item[];
}

async function assertCreatedAndListed(name: string, sentName: string = name) {
    const created = await postItem({ name: sentName });
    assert.strictEqual(created.status, 201, `POST /api/items status code for a ${name.length}-character name; body: ${JSON.stringify(created.body)}`);
    assert.strictEqual(typeof created.body.id, 'number', 'created item id is a number');
    assert.strictEqual(created.body.name, name, 'created item name');
    const listed = (await listItems()).filter((item) => item.id === created.body.id);
    assert.strictEqual(listed.length, 1, `GET /api/items lists the created item ${created.body.id}`);
    assert.strictEqual(listed[0].name, name, 'listed item name');
}

async function assertRefusedAndNotStored(sentName: unknown, expectedError: string | RegExp) {
    const before = await listItems();
    const maxIdBefore = before.reduce((max, item) => Math.max(max, item.id), 0);
    const refused = await postItem({ name: sentName });
    assert.strictEqual(refused.status, 400, `POST /api/items status code; body: ${JSON.stringify(refused.body)}`);
    if (typeof expectedError === 'string') {
        assert.deepStrictEqual(refused.body, { error: expectedError }, 'error body');
    } else {
        assert.strictEqual(typeof refused.body.error, 'string', 'error is a string');
        assert.match(refused.body.error, expectedError, 'error message');
    }
    const stored = String(sentName).trim();
    const after = await listItems();
    const leaked = after.filter((item) => item.id > maxIdBefore && item.name === stored);
    assert.deepStrictEqual(leaked, [], 'no item stored for the refused name');
}

test.describe('POST /api/items name length', () => {
    test('accepts a name of exactly 80 characters and lists it unchanged', async () => {
        await assertCreatedAndListed('a'.repeat(80));
    });

    test('accepts names longer than 8 characters but within the limit (9 and 40 characters)', async () => {
        await test.step('9 characters', async () => {
            await assertCreatedAndListed('abcdefghi');
        });
        await test.step('40 characters', async () => {
            await assertCreatedAndListed('b'.repeat(40));
        });
    });

    test('accepts and lists names of 9, 50 and 80 characters', async () => {
        for (const name of ['abcdefghi', 'f'.repeat(50), 'g'.repeat(80)]) {
            await test.step(`${name.length} characters`, async () => {
                await assertCreatedAndListed(name);
            });
        }
    });

    test('refuses a name of 81 characters with 400 and does not store it', async () => {
        await assertRefusedAndNotStored('c'.repeat(81), /80 characters/);
    });

    test('refuses a name of 1000 characters with 400 and does not store it', async () => {
        await assertRefusedAndNotStored('d'.repeat(1000), /80 characters/);
    });

    test('trims surrounding whitespace before checking the length', async () => {
        const name = 'e'.repeat(80);
        await assertCreatedAndListed(name, `  ${name}  `);
    });

    test('still refuses missing, empty, whitespace-only and non-string names', async () => {
        await test.step('missing name', async () => {
            const before = await listItems();
            const maxIdBefore = before.reduce((max, item) => Math.max(max, item.id), 0);
            const refused = await postItem({});
            assert.strictEqual(refused.status, 400, 'POST /api/items status code');
            assert.deepStrictEqual(refused.body, { error: 'name is required' }, 'error body');
            const added = (await listItems()).filter((item) => item.id > maxIdBefore && item.name === '');
            assert.deepStrictEqual(added, [], 'no item stored');
        });
        await test.step('empty name', async () => {
            await assertRefusedAndNotStored('', 'name is required');
        });
        await test.step('whitespace-only name', async () => {
            await assertRefusedAndNotStored('   ', 'name is required');
        });
        await test.step('numeric name', async () => {
            await assertRefusedAndNotStored(123, 'name is required');
        });
    });

    test('still creates and lists a short name', async () => {
        await assertCreatedAndListed('Pen');
    });
});
