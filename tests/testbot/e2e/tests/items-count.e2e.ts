// GET /api/items/count: the number of items, as JSON.
// Started from a Skyramp integration draft (Skyramp v1.3.56); the requests below are Skyramp client calls.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Reads a JSON response body and checks the response is JSON.
function jsonBody(response) {
    const contentType = response.responseHeaders?.['Content-Type'] ?? '';
    assert.match(contentType, /^application\/json/, 'Content-Type');
    return JSON.parse(response.responseBody);
}

async function getCount(client, cookies = undefined) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        cookies
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const body = jsonBody(countGetResponse);
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    return body;
}

async function listItems(client) {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = jsonBody(itemsGetResponse);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

test.describe('GET /api/items/count', () => {
    test('answers 200 with an integer count equal to the number of listed items', async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const items = await listItems(client);
        const body = await getCount(client);

        assert.deepStrictEqual(Object.keys(body), ['count'], 'body is {"count": N}');
        assert.strictEqual(body.count, items.length, 'count equals GET /api/items length');
    });

    test('goes up by exactly one per created item', async () => {
        test.setTimeout(60000);

        // Invocation of Skyramp Client
        const client = new SkyrampClient();
        const before = await getCount(client);

        // Request Body
        const itemsPostRequestBody = `{
            "name": "count-probe-a"
        }`;
        const nameA = uniqueSuffix("count-probe-a");

        // Execute Request
        const itemsPostResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPostRequestBody,
            dataOverride: {"name": nameA}
        });
        assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
        const createdA = JSON.parse(itemsPostResponse.responseBody);
        assert.strictEqual(createdA.name, nameA, 'first created item name');

        // Request Body
        const itemsPost1RequestBody = `{
            "name": "count-probe-b"
        }`;
        const nameB = uniqueSuffix("count-probe-b");

        // Execute Request
        const itemsPost1Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost1RequestBody,
            dataOverride: {"name": nameB}
        });
        assert.strictEqual(itemsPost1Response.statusCode, 201, 'status code');
        const createdB = JSON.parse(itemsPost1Response.responseBody);
        assert.strictEqual(createdB.name, nameB, 'second created item name');

        const after = await getCount(client);
        const items = await listItems(client);

        assert.strictEqual(after.count, before.count + 2, 'count after two creates is count before + 2');
        assert.strictEqual(after.count, items.length, 'count equals GET /api/items length');
        assert.ok(items.some((item) => item.id === createdA.id && item.name === nameA), 'first created item is listed');
        assert.ok(items.some((item) => item.id === createdB.id && item.name === nameB), 'second created item is listed');
    });

    test('stays the same when item creation is refused', async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();
        const before = await getCount(client);

        for (const refusedBody of ['{"name":"   "}', '{}', '{"name":123}', '{"name":null}']) {
            const refusedPostResponse = await client.sendRequest({
                url: URL_localhost,
                path: "/api/items",
                method: "POST",
                body: refusedBody,
                headers: { 'Content-Type': 'application/json' }
            });
            assert.strictEqual(refusedPostResponse.statusCode, 400, `status code for ${refusedBody}`);
        }

        const after = await getCount(client);
        assert.strictEqual(after.count, before.count, 'count is unchanged after refused creates');
    });

    test('is readable without signing in, with the same count as when signed in', async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const loginResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/login",
            method: "POST",
            formParams: {
                email: process.env.SKYRAMP_UI_USERNAME,
                password: process.env.SKYRAMP_UI_PASSWORD
            }
        });
        assert.strictEqual(loginResponse.statusCode, 303, 'sign-in status code');
        const session = loginResponse.cookies?.session;
        assert.ok(session, 'sign-in set a session cookie');

        const signedIn = await getCount(client, { session });
        const signedOut = await getCount(client);

        assert.strictEqual(signedOut.count, signedIn.count, 'signed-out count equals signed-in count');
    });
});
