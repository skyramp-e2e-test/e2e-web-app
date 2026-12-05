// Started from a Skyramp v1.3.56 integration draft (POST /api/items, GET /api/items/{id}, GET /api/items).
// Functional tests of GET /api/items/:id and of the item list route registered beside it.

import { test, SkyrampClient, getBaseUrl, getResponseValue, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

const ID_ERROR = { error: 'id must be a positive integer' };
const NOT_FOUND = { error: 'Not found' };

type Item = { id: number; name: string; created_at: string };

function authHeaders(): { [name: string]: string } {
    // Definition of authentication header
    const headers: { [name: string]: string } = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function bodyOf(response: any): any {
    return JSON.parse(response.responseBody);
}

// Creates an item whose name is unique to this run, padded with spaces the API trims.
// Items have no delete route; the tracker's DELETE answers 404, which it counts as clean.
async function createItem(client: SkyrampClient, tracker: any, headers: { [name: string]: string }, base: string) {
    const uniqueName = uniqueSuffix(base);
    // Request Body
    const itemsPostRequestBody = `{
        "name": "  ${base}  "
    }`;

    // Execute Request
    const itemsPostResponse: any = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: headers,
        dataOverride: { "name": `  ${uniqueName}  ` }
    });
    const items_items_items = getResponseValue(itemsPostResponse, "id");
    // Track this resource for cleanup at the end of the test.
    tracker.trackForCleanup({
        label: "items_items",
        url: URL_localhost,
        path: "/api/items/{items}",
        method: "DELETE",
        headers: headers,
        pathParams: { "items": items_items_items }
    });

    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const created: Item = bodyOf(itemsPostResponse);
    assert.strictEqual(created.name, uniqueName, 'POST trims the name');
    return created;
}

async function getById(client: SkyrampClient, id: string | number, headers: { [name: string]: string }) {
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items/{items}",
        method: "GET",
        headers: headers,
        pathParams: { "items": id }
    }) as Promise<any>;
}

async function getPath(client: SkyrampClient, path: string, headers: { [name: string]: string } = authHeaders()) {
    return client.sendRequest({
        url: URL_localhost,
        path: path,
        method: "GET",
        headers: headers
    }) as Promise<any>;
}

test('returns the stored item for an existing id, and the id selects the record', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    await client.withResourceTracker(async (tracker) => {
        const first = await createItem(client, tracker, headers, "Probe item");
        const second = await createItem(client, tracker, headers, "Second probe item");

        const firstResponse = await getById(client, first.id, headers);
        assert.strictEqual(firstResponse.statusCode, 200, 'status code');
        const firstBody = bodyOf(firstResponse);
        // Exactly the item as POST returned it: same id, trimmed name, created_at, and no other field.
        assert.deepStrictEqual(firstBody, first);
        assert.deepStrictEqual(Object.keys(firstBody).sort(), ['created_at', 'id', 'name']);

        const listResponse = await getPath(client, "/api/items", headers);
        assert.strictEqual(listResponse.statusCode, 200, 'status code');
        const listed = (bodyOf(listResponse) as Item[]).find((item) => item.id === first.id);
        assert.deepStrictEqual(firstBody, listed);

        const secondResponse = await getById(client, second.id, headers);
        assert.strictEqual(secondResponse.statusCode, 200, 'status code');
        const secondBody = bodyOf(secondResponse);
        assert.deepStrictEqual(secondBody, second);
        assert.notStrictEqual(secondBody.name, first.name);
    });
});

test('is readable without a session and with an invalid session cookie', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    await client.withResourceTracker(async (tracker) => {
        const created = await createItem(client, tracker, headers, "Public probe item");

        const noCookie = await getById(client, created.id, {});
        assert.strictEqual(noCookie.statusCode, 200, 'status code without a cookie');
        assert.deepStrictEqual(bodyOf(noCookie), created);

        const badCookie = await getById(client, created.id, { Cookie: "session=garbage" });
        assert.strictEqual(badCookie.statusCode, 200, 'status code with an invalid session cookie');
        assert.deepStrictEqual(bodyOf(badCookie), created);
    });
});

test('answers a well-formed id with no item with the app\'s not-found response', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const unknownRoute = await getPath(client, "/api/no-such-route", headers);
    assert.strictEqual(unknownRoute.statusCode, 404, 'status code of an unknown route');
    assert.deepStrictEqual(bodyOf(unknownRoute), NOT_FOUND);

    // 999999 is not reached by a test database; 2147483647 is the largest id items.id (SERIAL) holds.
    for (const id of ["999999", "2147483647"]) {
        const response = await getById(client, id, headers);
        assert.strictEqual(response.statusCode, 404, `status code for id ${id}`);
        assert.deepStrictEqual(bodyOf(response), NOT_FOUND, `body for id ${id}`);
    }
});

test('refuses non-numeric ids as malformed', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    // " " goes out as /api/items/%20.
    for (const id of ["abc", "1abc", "NaN", "Infinity", " "]) {
        const response = await getById(client, id, headers);
        assert.strictEqual(response.statusCode, 400, `status code for id ${JSON.stringify(id)}`);
        assert.deepStrictEqual(bodyOf(response), ID_ERROR, `body for id ${JSON.stringify(id)}`);
    }
});

test('refuses zero and negative ids', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    for (const id of ["0", "-1", "-0"]) {
        const response = await getById(client, id, headers);
        assert.strictEqual(response.statusCode, 400, `status code for id ${id}`);
        assert.deepStrictEqual(bodyOf(response), ID_ERROR, `body for id ${id}`);
    }
});

test('refuses non-integer numbers', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    for (const id of ["1.5", "1e400"]) {
        const response = await getById(client, id, headers);
        assert.strictEqual(response.statusCode, 400, `status code for id ${id}`);
        assert.deepStrictEqual(bodyOf(response), ID_ERROR, `body for id ${id}`);
    }
});

test('answers an id beyond the range of items.id without a server error', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    // 2147483648 is int4 max + 1; none of these can be an item's id.
    const answers: string[] = [];
    for (const id of ["2147483648", "9999999999", "1e20"]) {
        const response = await getById(client, id, headers);
        const body = bodyOf(response);
        answers.push(`${id} -> ${response.statusCode} ${JSON.stringify(body)}`);
        const refused = response.statusCode === 400 && body.error === ID_ERROR.error;
        const notFound = response.statusCode === 404 && JSON.stringify(body) === JSON.stringify(NOT_FOUND);
        assert.ok(refused || notFound,
            `expected 400 ${JSON.stringify(ID_ERROR)} or 404 ${JSON.stringify(NOT_FOUND)}; got ${answers.join('; ')}`);
    }
});

test('the item list still answers at /api/items and /api/items/', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    await client.withResourceTracker(async (tracker) => {
        const first = await createItem(client, tracker, headers, "List probe item");
        const second = await createItem(client, tracker, headers, "Second list probe item");

        for (const path of ["/api/items", "/api/items/"]) {
            const response = await getPath(client, path, headers);
            assert.strictEqual(response.statusCode, 200, `status code for ${path}`);
            const list = bodyOf(response) as Item[];
            assert.ok(Array.isArray(list), `${path} answers an array`);
            const ids = list.map((item) => item.id);
            assert.deepStrictEqual([...ids].sort((a, b) => a - b), ids, `${path} is ordered by id`);
            const mine = list.filter((item) => item.id === first.id || item.id === second.id);
            assert.deepStrictEqual(mine, [first, second], `${path} lists both created items`);
        }
    });
});
