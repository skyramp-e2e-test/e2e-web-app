// Contract tests for GET /api/items/count.
// Started from a Skyramp integration draft (Skyramp v1.3.56); requests go through Skyramp's client.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The tests in this file read and change the shared item count, so they run one after another.
test.describe.configure({ mode: 'serial' });

function authHeaders(): { [name: string]: string } {
    const headers: { [name: string]: string } = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function getItems(client: SkyrampClient, headers: { [name: string]: string }) {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: headers
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items answers a JSON array');
    return items as Array<{ id: number; name: string }>;
}

async function getCount(client: SkyrampClient, headers: { [name: string]: string }, cookies?: { [name: string]: string }) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: headers,
        ...(cookies ? { cookies } : {})
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'count body has only the key "count"');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    return { response: countGetResponse, count: body.count as number };
}

async function createItem(client: SkyrampClient, headers: { [name: string]: string }) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
    const name = uniqueSuffix("count-probe");

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: { ...headers, "Content-Type": "application/json" },
        dataOverride: { "name": name }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, name, 'created item has the name sent');
    return name;
}

test('count equals the number of items listed, as a JSON integer', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    // Read the list on both sides of the count, so the comparison is made against a list that held still.
    let before = await getItems(client, headers);
    let countResult = await getCount(client, headers);
    let after = await getItems(client, headers);
    for (let attempt = 0; attempt < 5 && JSON.stringify(before) !== JSON.stringify(after); attempt++) {
        before = after;
        countResult = await getCount(client, headers);
        after = await getItems(client, headers);
    }
    assert.deepStrictEqual(after, before, 'item list held still while the count was read');

    const contentType = Object.entries(countResult.response.responseHeaders || {})
        .find(([key]) => key.toLowerCase() === 'content-type')?.[1];
    assert.match(String(contentType), /^application\/json/, 'count Content-Type');
    assert.deepStrictEqual(JSON.parse(countResult.response.responseBody), { count: before.length });
});

test('count rises by exactly one for each item created', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const { count: c0 } = await getCount(client, headers);

    const firstName = await createItem(client, headers);
    const { count: c1 } = await getCount(client, headers);
    assert.strictEqual(c1, c0 + 1, 'count after the first create');

    const secondName = await createItem(client, headers);
    const { count: c2 } = await getCount(client, headers);
    assert.strictEqual(c2, c0 + 2, 'count after the second create');

    const items = await getItems(client, headers);
    assert.strictEqual(items.length, c0 + 2, 'GET /api/items lists as many items as the count');
    assert.ok(items.some((item) => item.name === firstName), `${firstName} is listed`);
    assert.ok(items.some((item) => item.name === secondName), `${secondName} is listed`);
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const { count: c0 } = await getCount(client, headers);

    for (const refusedBody of ['{}', '{"name": "   "}']) {
        const refused = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: refusedBody,
            headers: { ...headers, "Content-Type": "application/json" }
        });
        assert.strictEqual(refused.statusCode, 400, `POST /api/items ${refusedBody} status code`);
        assert.deepStrictEqual(JSON.parse(refused.responseBody), { error: 'name is required' }, `POST /api/items ${refusedBody} body`);
    }

    const { count: cAfter } = await getCount(client, headers);
    assert.strictEqual(cAfter, c0, 'count after the refused creates');
});

test('count is readable signed out and gives a signed-in user the same answer', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must hold the seeded test user');

    // Sign in through the login form to get the session cookie.
    const loginResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        formParams: { email, password }
    });
    const session = (loginResponse.cookies || {})['session'];
    assert.ok(session, `sign-in set a session cookie (status ${loginResponse.statusCode})`);

    // No Cookie and no Authorization header: a signed-out reader.
    const { response: signedOutResponse, count: signedOutCount } = await getCount(client, {});
    assert.deepStrictEqual(JSON.parse(signedOutResponse.responseBody), { count: signedOutCount });

    const { count: signedInCount } = await getCount(client, {}, { session });
    assert.strictEqual(signedInCount, signedOutCount, 'signed-in count equals signed-out count');
});
