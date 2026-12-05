// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: the number of items stored, agreeing with GET /api/items.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// The requests of each test read a shared count, so this file's tests run one at a time.
test.describe.configure({ mode: 'serial' });

function authHeaders(): Record<string, string> {
    // Definition of authentication header
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != '') {
        headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function header(response: any, name: string): string {
    const all = response.responseHeaders || {};
    const key = Object.keys(all).find((k) => k.toLowerCase() === name.toLowerCase());
    const value = key === undefined ? '' : all[key];
    return Array.isArray(value) ? value.join(', ') : String(value);
}

async function getCount(client: SkyrampClient, headers: Record<string, string>): Promise<number> {
    const countGetResponse: any = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        headers: headers,
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    return body.count;
}

async function listItems(client: SkyrampClient, headers: Record<string, string>): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse: any = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
        headers: headers,
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items answers an array');
    return items;
}

async function createItem(client: SkyrampClient, headers: Record<string, string>, base: string): Promise<{ id: number; name: string }> {
    const name = uniqueSuffix(base);
    // Request Body
    const itemsPostRequestBody = JSON.stringify({ name: base });
    const itemsPostResponse: any = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        headers: { ...headers, 'Content-Type': 'application/json' },
        dataOverride: { name: name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name, 'created item has the name sent');
    return created;
}

test('count answers 200 with a JSON integer equal to the number of items listed', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const items = await listItems(client, headers);

    const countGetResponse: any = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        headers: headers,
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(header(countGetResponse, 'content-type'), /^application\/json/, 'content-type');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body is {"count": N}');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.strictEqual(body.count, items.length, 'count equals the length of GET /api/items');
});

test('count goes up by exactly one for each item created', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const c0 = await getCount(client, headers);

    const first = await createItem(client, headers, 'count-probe');
    const c1 = await getCount(client, headers);
    assert.strictEqual(c1, c0 + 1, 'count after one create is the count before + 1');

    const items = await listItems(client, headers);
    assert.ok(items.some((i) => i.id === first.id && i.name === first.name), 'created item is listed');
    assert.strictEqual(items.length, c1, 'count still equals the length of GET /api/items');

    await createItem(client, headers, 'count-probe');
    await createItem(client, headers, 'count-probe');
    const c3 = await getCount(client, headers);
    assert.strictEqual(c3, c0 + 3, 'count after three creates is the count before + 3');
});

test('a refused create (name missing or blank) does not change the count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const c0 = await getCount(client, headers);

    for (const itemsPostRequestBody of ['{}', '{"name":"   "}']) {
        const itemsPostResponse: any = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            body: itemsPostRequestBody,
            headers: { ...headers, 'Content-Type': 'application/json' },
        });
        assert.strictEqual(itemsPostResponse.statusCode, 400, `POST ${itemsPostRequestBody} status code`);
        assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: 'name is required' }, `POST ${itemsPostRequestBody} body`);
    }

    const c1 = await getCount(client, headers);
    assert.strictEqual(c1, c0, 'count after refused creates equals the count before');
});

test('count can be read without signing in, the same as with a session', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    // No session cookie (and no other credentials).
    const anonymousResponse: any = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        headers: {},
    });
    assert.strictEqual(anonymousResponse.statusCode, 200, 'status code without a session');
    const anonymous = JSON.parse(anonymousResponse.responseBody);
    assert.strictEqual(typeof anonymous.count, 'number', 'count without a session is a JSON number');

    // Sign in as the seeded test user (the run supplies its login) and take the signed session cookie.
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD hold the seeded test user login');
    const login = await fetch(`${URL_localhost}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ email, password }).toString(),
        redirect: 'manual',
    });
    assert.strictEqual(login.status, 303, 'sign-in redirects');
    assert.strictEqual(login.headers.get('location'), '/items', 'sign-in succeeded');
    const sessionCookie = (login.headers.get('set-cookie') || '').split(';')[0];
    assert.match(sessionCookie, /^session=/, 'sign-in sets the session cookie');

    const signedInResponse: any = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        headers: { Cookie: sessionCookie },
    });
    assert.strictEqual(signedInResponse.statusCode, 200, 'status code with a session');
    const signedIn = JSON.parse(signedInResponse.responseBody);

    assert.strictEqual(anonymous.count, signedIn.count, 'count without a session equals the count with one');
});
