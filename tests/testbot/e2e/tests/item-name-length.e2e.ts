// Started from a Skyramp v1.3.56 contract test draft for POST /api/items, strengthened to the
// item-name length rules: names of up to 80 characters are accepted, longer ones refused with 400.
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

// Invocation of Skyramp Client
const client = new SkyrampClient();

// Definition of authentication header
function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function postItem(body: unknown): Promise<{ status: number; json: any }> {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify(body),
    headers: authHeaders(),
  });
  const text = response.responseBody ?? "";
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: response.statusCode as number, json };
}

async function listItems(): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.responseBody as string) as Item[];
}

// A run-unique name of exactly `length` characters, starting with `prefix`.
function nameOfLength(prefix: string, length: number): string {
  const base = uniqueSuffix(prefix);
  if (base.length > length) throw new Error(`prefix too long for ${length} characters`);
  return base.padEnd(length, "x");
}

// A run-unique name of `length` (<= 16) alphanumeric characters.
function shortUniqueName(length: number): string {
  const token = (Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/g, "");
  return ("n" + token.split("").reverse().join("")).slice(0, length);
}

async function expectCreatedAndListed(name: string, storedName = name): Promise<void> {
  const created = await postItem({ name });
  expect(created.status, `POST name of ${name.length} chars`).toBe(201);
  expect(created.json.name).toBe(storedName);
  expect(created.json.name.length).toBe(storedName.length);
  expect(typeof created.json.id).toBe("number");
  const items = await listItems();
  const listed = items.find((item) => item.id === created.json.id);
  expect(listed, `item ${created.json.id} listed by GET /api/items`).toBeDefined();
  expect(listed!.name).toBe(storedName);
}

async function expectRefusedAsTooLong(name: string): Promise<void> {
  const refused = await postItem({ name });
  expect(refused.status, `POST name of ${name.length} chars`).toBe(400);
  expect(typeof refused.json.error).toBe("string");
  expect(refused.json.error).toContain("80");
  const items = await listItems();
  expect(items.filter((item) => item.name === name.trim())).toEqual([]);
}

test.describe("POST /api/items name length", () => {
  test("accepts a name of exactly 80 characters and stores it whole", async () => {
    const name = nameOfLength("L80-", 80);
    expect(name.length).toBe(80);
    await expectCreatedAndListed(name);
  });

  // 9 characters has its own test below, so a failure there does not hide these.
  test("accepts names of 40 and 79 characters", async () => {
    for (const length of [40, 79]) {
      const name = nameOfLength(`L${length}-`, length);
      expect(name.length).toBe(length);
      await test.step(`${length} characters`, async () => {
        await expectCreatedAndListed(name);
      });
    }
  });

  test("accepts a name of 9 characters", async () => {
    const name = shortUniqueName(9);
    expect(name.length).toBe(9);
    await expectCreatedAndListed(name);
  });

  test("still accepts short names of 1 and 8 characters", async () => {
    await expectCreatedAndListed("x");
    const name = shortUniqueName(8);
    expect(name.length).toBe(8);
    await expectCreatedAndListed(name);
  });

  test("counts the trimmed name: 80 characters with surrounding spaces is stored trimmed", async () => {
    const name = nameOfLength("T80-", 80);
    const raw = "  " + name + "  ";
    expect(raw.length).toBe(84);
    await expectCreatedAndListed(raw, name);
  });

  test("refuses a name of 81 characters and stores nothing", async () => {
    const name = nameOfLength("L81-", 81);
    expect(name.length).toBe(81);
    await expectRefusedAsTooLong(name);
  });

  test("refuses names of 500 and 10000 characters and stores nothing", async () => {
    for (const length of [500, 10000]) {
      await test.step(`${length} characters`, async () => {
        await expectRefusedAsTooLong(nameOfLength(`L${length}-`, length));
      });
    }
  });

  test("counts interior spaces: 40 + space + 40 characters is refused", async () => {
    const half = nameOfLength("S-", 40);
    const name = half + " " + "y".repeat(40);
    expect(name.length).toBe(81);
    await expectRefusedAsTooLong(name);
  });

  test("still refuses a missing, empty, blank or non-string name with name is required", async () => {
    const before = await listItems();
    const maxIdBefore = before.reduce((max, item) => Math.max(max, item.id), 0);
    for (const body of [{}, { name: "" }, { name: "   " }, { name: 123 }]) {
      await test.step(JSON.stringify(body), async () => {
        const refused = await postItem(body);
        expect(refused.status).toBe(400);
        expect(refused.json).toEqual({ error: "name is required" });
      });
    }
    const after = await listItems();
    const createdByThese = after.filter(
      (item) => item.id > maxIdBefore && ["", "   ", "123"].includes(item.name),
    );
    expect(createdByThese).toEqual([]);
  });

  test("80 characters is accepted while the same name with one more character is refused", async () => {
    const name80 = nameOfLength("B-", 80);
    const name81 = name80 + "z";
    expect(name81.length).toBe(81);
    await expectCreatedAndListed(name80);
    await expectRefusedAsTooLong(name81);
  });
});
