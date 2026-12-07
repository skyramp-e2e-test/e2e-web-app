// Contract tests of POST /api/items name length limit (EWA-10 AC1, EWA-10 AC2).
// Started from a Skyramp contract draft for POST /api/items.
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");
const LIMIT = 60;

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

// A run-unique name of exactly `length` characters (code points), ending in `fill`.
function uniqueName(length: number, fill = "a"): string {
  const prefix = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}-`;
  return prefix + fill.repeat(length - prefix.length);
}

type Item = { id: number; name: string; created_at: string };

async function postItem(name: unknown) {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: authHeaders(),
  });
  let json: any = undefined;
  try {
    json = JSON.parse(response.responseBody ?? "");
  } catch {
    json = undefined;
  }
  return { status: response.statusCode, json };
}

async function listItems(): Promise<Item[]> {
  const client = new SkyrampClient();
  const response = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: authHeaders(),
  });
  expect(response.statusCode).toBe(200);
  return JSON.parse(response.responseBody ?? "[]");
}

async function expectRefusedWithLimit(name: string) {
  const res = await postItem(name);
  expect.soft(res.status, `status for a ${[...name.trim()].length}-character name`).toBe(400);
  expect.soft(res.json?.error, "error message").toContain(String(LIMIT));
  return res;
}

async function expectCreatedAndListed(name: string, stored = name) {
  const res = await postItem(name);
  expect.soft(res.status, `status for a ${[...stored].length}-character name`).toBe(201);
  expect.soft(res.json?.name, "created name").toBe(stored);
  expect.soft(typeof res.json?.id, "created id").toBe("number");
  const items = await listItems();
  const listed = items.filter((i) => i.id === res.json?.id);
  expect.soft(listed, "item listed under its id").toEqual([expect.objectContaining({ id: res.json?.id, name: stored })]);
  return res;
}

// Items have no delete route, so names created here stay in the app; each is run-unique.

test.describe("POST /api/items name length limit", () => {
  test("a 61-character name is refused with 400 stating the 60-character limit", async () => {
    await expectRefusedWithLimit(uniqueName(61));
  });

  test("names of 70 and 80 characters are refused with 400 stating the 60-character limit", async () => {
    await test.step("70 characters", async () => {
      await expectRefusedWithLimit(uniqueName(70, "b"));
    });
    await test.step("80 characters", async () => {
      await expectRefusedWithLimit(uniqueName(80, "b"));
    });
  });

  test("names of 81 and 1000 characters are refused with 400 stating the 60-character limit", async () => {
    await test.step("81 characters", async () => {
      await expectRefusedWithLimit(uniqueName(81));
    });
    await test.step("1000 characters", async () => {
      await expectRefusedWithLimit(uniqueName(1000));
    });
  });

  test("a refused 61-character name is not stored", async () => {
    const name = uniqueName(61);
    const before = await listItems();
    expect(before.filter((i) => i.name === name)).toHaveLength(0);
    const res = await postItem(name);
    expect.soft(res.status).toBe(400);
    const after = await listItems();
    expect(after.filter((i) => i.name === name || i.name.startsWith(name.slice(0, 20)))).toHaveLength(0);
  });

  test("surrounding whitespace is not counted: padded 60 characters is stored trimmed, padded 61 is refused", async () => {
    await test.step("5 spaces + 60 characters + 5 spaces is accepted and trimmed", async () => {
      const core = uniqueName(60);
      await expectCreatedAndListed(`     ${core}     `, core);
    });
    await test.step("5 spaces + 61 characters + 5 spaces is refused", async () => {
      await expectRefusedWithLimit(`     ${uniqueName(61)}     `);
    });
  });

  test("a name of exactly 60 characters is created and listed", async () => {
    const name = uniqueName(60);
    expect(name).toHaveLength(60);
    await expectCreatedAndListed(name);
  });

  test("names of 1 and 59 characters are created and listed", async () => {
    await test.step("1 character", async () => {
      await expectCreatedAndListed("x");
    });
    await test.step("59 characters", async () => {
      await expectCreatedAndListed(uniqueName(59));
    });
  });

  test("a 60-character name of characters outside the BMP is created and listed unchanged", async () => {
    // 60 code points of U+1D49C (each one character, two UTF-16 code units).
    const name = "\u{1D49C}".repeat(60);
    expect([...name]).toHaveLength(60);
    await expectCreatedAndListed(name);
  });
});
