// Contract tests for POST /api/items and GET /api/items (EWA-9 AC1, AC2; R1).
// Started from a Skyramp contract draft for POST /api/items.
import { test, expect, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import { execFileSync } from "child_process";
import * as path from "path";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

// Message the base build's POST /api/items answers for a missing or empty name.
const NAME_REQUIRED = "name is required";

type Item = { id: number; name: string; created_at: string };

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

function unique(): string {
  return `tb-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

async function postItem(client: SkyrampClient, body: string) {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body,
    headers: authHeaders(),
  });
  let json: any = null;
  try {
    json = JSON.parse(response.responseBody);
  } catch {
    json = null;
  }
  return { status: response.statusCode, json };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.responseBody);
}

const blankCount = (items: Item[]) => items.filter((i) => i.name.trim() === "").length;

// Asserts a refused create: 400, the name-required error, and no blank item stored.
async function expectRefused(client: SkyrampClient, body: string) {
  const before = blankCount(await listItems(client));
  const res = await postItem(client, body);
  expect.soft(res.status, `status for ${body}`).toBe(400);
  expect.soft(res.json, `body for ${body}`).toEqual({ error: NAME_REQUIRED });
  const after = await listItems(client);
  if (res.json && typeof res.json.id === "number") {
    expect.soft(after.map((i) => i.id), `item ${res.json.id} stored for ${body}`).not.toContain(res.json.id);
  }
  expect.soft(blankCount(after), `blank items after ${body}`).toBe(before);
  return res;
}

// The app has no route to delete items; remove what these tests stored from the database.
test.afterAll(() => {
  const script = path.resolve(__dirname, "../../../../.skyramp/cleanup/remove-test-items.sh");
  try {
    execFileSync("bash", [script], { stdio: "ignore" });
  } catch {
    // cleanup is best effort; the run's cleanup command runs it again
  }
});

test.describe("POST /api/items", () => {
  test("creates an item from a valid name and a later GET returns it", async () => {
    const client = new SkyrampClient();
    const name = `Persist ${unique()}`;
    const created = await postItem(client, JSON.stringify({ name }));
    expect(created.status).toBe(201);
    expect(Object.keys(created.json).sort()).toEqual(["created_at", "id", "name"]);
    expect(Number.isInteger(created.json.id)).toBe(true);
    expect(created.json.name).toBe(name);
    expect(Number.isNaN(Date.parse(created.json.created_at))).toBe(false);

    const items = await listItems(client);
    const listed = items.filter((i) => i.id === created.json.id);
    expect(listed).toEqual([{ id: created.json.id, name, created_at: created.json.created_at }]);
  });

  test("trims a valid name and answers 201 with the created item", async () => {
    const client = new SkyrampClient();
    const name = `Spec item ${unique()}`;
    const created = await postItem(client, JSON.stringify({ name: `  ${name}  ` }));
    expect(created.status).toBe(201);
    expect(Number.isInteger(created.json.id)).toBe(true);
    expect(created.json.name).toBe(name);
    expect(Number.isNaN(Date.parse(created.json.created_at))).toBe(false);
    const listed = (await listItems(client)).find((i) => i.id === created.json.id);
    expect(listed?.name).toBe(name);
  });

  test("refuses an empty name with 400 and stores nothing", async () => {
    await expectRefused(new SkyrampClient(), JSON.stringify({ name: "" }));
  });

  test("refuses a whitespace-only name the same way as an empty name", async () => {
    const client = new SkyrampClient();
    const spaces = await expectRefused(client, JSON.stringify({ name: "   " }));
    const empty = await postItem(client, JSON.stringify({ name: "" }));
    expect.soft(spaces.status).toBe(empty.status);
    expect.soft(spaces.json?.error).toBe(empty.json?.error);
  });

  test("refuses a missing, null or non-string name with 400 and stores nothing", async () => {
    const client = new SkyrampClient();
    await expectRefused(client, JSON.stringify({}));
    await expectRefused(client, JSON.stringify({ name: null }));
    await expectRefused(client, JSON.stringify({ name: 123 }));
  });

  test("answers 400 to a request without a name", async () => {
    await expectRefused(new SkyrampClient(), "{}");
  });
});
