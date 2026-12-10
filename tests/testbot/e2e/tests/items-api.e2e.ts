// Contract tests of POST /api/items and its read-back through GET /api/items (EWA-9 AC1, AC2).
// Started from a Skyramp integration draft. The app has no delete route for items, so what these tests create is
// named "Testbot ..." (or "x") and removed by .skyramp/cleanup/remove-test-items.sh.
import { test, expect, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import { apiAuthHeaders, apiBaseUrl } from "../support/app-env";

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

async function postItem(body: string) {
  const response = await client.sendRequest({
    url: apiBaseUrl(),
    path: "/api/items",
    method: "POST",
    body,
    headers: apiAuthHeaders(),
  });
  return { status: response.statusCode, body: JSON.parse(response.responseBody) };
}

async function listItems(): Promise<Item[]> {
  const response = await client.sendRequest({
    url: apiBaseUrl(),
    path: "/api/items",
    method: "GET",
    headers: apiAuthHeaders(),
  });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.responseBody) as Item[];
}

/** Items added since `before` whose name is empty once trimmed: a refused request must add none. */
function blankItemsSince(before: Item[], after: Item[]): Item[] {
  const seen = new Set(before.map((item) => item.id));
  return after.filter((item) => !seen.has(item.id) && item.name.trim() === "");
}

async function expectRefused(requestBody: string) {
  const before = await listItems();
  const response = await postItem(requestBody);
  expect(response.status, `POST /api/items ${requestBody}`).toBe(400);
  expect(response.body).toEqual({ error: "name is required" });
  const after = await listItems();
  expect(blankItemsSince(before, after)).toEqual([]);
}

test.describe("POST /api/items", () => {
  test("refuses an empty name with 400 and adds no item", async () => {
    await expectRefused(`{"name": ""}`);
  });

  test("refuses a whitespace-only name with 400 and adds no item", async () => {
    await expectRefused(`{"name": "   "}`);
  });

  test("refuses a request with no name field with 400 and adds no item", async () => {
    await expectRefused(`{}`);
  });

  test("refuses a name that is not a string with 400 and adds no item", async () => {
    await expectRefused(`{"name": 123}`);
  });

  test("returns a created name unchanged on a later read of the list", async () => {
    const name = uniqueSuffix("Testbot Persist");
    const created = await postItem(JSON.stringify({ name }));
    expect(created.status).toBe(201);
    expect(created.body.name).toBe(name);
    expect(typeof created.body.id).toBe("number");

    const matching = (await listItems()).filter((item) => item.id === created.body.id);
    expect(matching.map((item) => ({ id: item.id, name: item.name }))).toEqual([{ id: created.body.id, name }]);
  });

  test("stores a name padded by spaces with the spaces trimmed", async () => {
    const name = uniqueSuffix("Testbot Padded");
    const created = await postItem(JSON.stringify({ name: `  ${name}  ` }));
    expect(created.status).toBe(201);
    expect(created.body.name).toBe(name);

    const matching = (await listItems()).filter((item) => item.id === created.body.id);
    expect(matching.map((item) => item.name)).toEqual([name]);
  });
});
