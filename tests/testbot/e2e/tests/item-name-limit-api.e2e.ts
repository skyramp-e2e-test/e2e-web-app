// Contract tests for POST /api/items item-name length limit (EWA-10 AC1, EWA-10 AC2), and the
// required-name check the same handler keeps. Started from a Skyramp contract draft.
import { test, expect, SkyrampClient, getResponseValue } from "@skyramp/skyramp";
import { appUrl, itemNameOfLength, TEST_ITEM_PREFIX } from "../support/item-names";

const URL = appUrl();

type Item = { id: number; name: string; created_at: string };

async function postItem(client: SkyrampClient, body: Record<string, unknown>) {
  return client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const res = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: {} });
  expect(res.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(res.responseBody as string) as Item[];
}

/**
 * Sends an over-limit name and checks it is refused with a message stating the 60-character limit. Soft checks, so
 * the caller still reads back whether the name was stored.
 */
async function expectRefusedOverLimit(client: SkyrampClient, sent: string) {
  const res = await postItem(client, { name: sent });
  expect.soft(res.statusCode, `status for a ${sent.length}-character name`).toBe(400);
  const error = String(getResponseValue(res, "error"));
  expect.soft(error, "error message states the 60-character limit").toMatch(/\b60\b/);
  expect.soft(error, "error message does not state another limit").not.toMatch(/\b80\b/);
}

test.describe("POST /api/items name length limit", () => {
  test("refuses a 61-character name with 400 stating the 60-character limit and does not store it", async () => {
    const client = new SkyrampClient();
    const name = itemNameOfLength(61, "r1a");
    expect(name).toHaveLength(61);

    await expectRefusedOverLimit(client, name);

    const items = await listItems(client);
    expect(items.filter((i) => i.name === name), "refused 61-character name is not listed").toHaveLength(0);
  });

  test("does not store a refused 70-character name", async () => {
    const client = new SkyrampClient();
    const name = itemNameOfLength(70, "r1b");
    expect(name).toHaveLength(70);

    await expectRefusedOverLimit(client, name);

    const items = await listItems(client);
    expect(items.filter((i) => i.name === name), "refused 70-character name is not listed").toHaveLength(0);
  });

  test("refuses 80- and 81-character names with a message stating 60, not 80", async () => {
    const client = new SkyrampClient();
    const name80 = itemNameOfLength(80, "r1c80");
    const name81 = itemNameOfLength(81, "r1c81");

    await test.step("80 characters", async () => {
      await expectRefusedOverLimit(client, name80);
    });
    await test.step("81 characters", async () => {
      await expectRefusedOverLimit(client, name81);
    });

    const items = await listItems(client);
    expect.soft(items.filter((i) => i.name === name80), "80-character name is not listed").toHaveLength(0);
    expect.soft(items.filter((i) => i.name === name81), "81-character name is not listed").toHaveLength(0);
  });

  test("counts the limit on the trimmed name: 61 characters inside spaces are refused", async () => {
    const client = new SkyrampClient();
    const core = itemNameOfLength(61, "r1d", "b");
    const sent = "  " + core + "  ";

    await expectRefusedOverLimit(client, sent);

    const items = await listItems(client);
    expect(items.filter((i) => i.name === core || i.name === sent), "padded 61-character name is not listed").toHaveLength(0);
  });

  test("adds a name of exactly 60 characters and lists it unchanged", async () => {
    const client = new SkyrampClient();
    const name = itemNameOfLength(60, "r2a");
    expect(name).toHaveLength(60);

    const res = await postItem(client, { name });
    expect(res.statusCode, "status for a 60-character name").toBe(201);
    expect(getResponseValue(res, "name"), "created item's name").toBe(name);
    const id = getResponseValue(res, "id");

    const listed = (await listItems(client)).filter((i) => i.name === name);
    expect(listed, "60-character name is listed exactly once").toHaveLength(1);
    expect(listed[0].id).toBe(id);
    expect(listed[0].name).toHaveLength(60);
  });

  test("still adds a short name", async () => {
    const client = new SkyrampClient();
    const name = `${TEST_ITEM_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
    expect(name.length).toBeLessThan(60);

    const res = await postItem(client, { name });
    expect(res.statusCode, "status for a short name").toBe(201);
    expect(getResponseValue(res, "name")).toBe(name);

    const listed = (await listItems(client)).filter((i) => i.name === name);
    expect(listed, "short name is listed exactly once").toHaveLength(1);
  });

  test("accepts a 60-character name inside spaces and stores it trimmed", async () => {
    const client = new SkyrampClient();
    const core = itemNameOfLength(60, "r2c");
    const sent = "  " + core + "  ";

    const res = await postItem(client, { name: sent });
    expect(res.statusCode, "status for a padded 60-character name").toBe(201);
    expect(getResponseValue(res, "name"), "created item's name is trimmed").toBe(core);

    const items = await listItems(client);
    expect(items.filter((i) => i.name === core), "trimmed name is listed exactly once").toHaveLength(1);
    expect(items.filter((i) => i.name === sent), "untrimmed name is not listed").toHaveLength(0);
  });
});

test.describe("POST /api/items required name", () => {
  for (const [label, body] of [
    ["a missing", {}],
    ["an empty", { name: "" }],
    ["a whitespace-only", { name: "   " }],
  ] as const) {
    test(`refuses ${label} name with 400 'name is required'`, async () => {
      const client = new SkyrampClient();
      const res = await postItem(client, body);
      expect(res.statusCode).toBe(400);
      expect(getResponseValue(res, "error")).toBe("name is required");

      const items = await listItems(client);
      expect(items.filter((i) => i.name.trim() === ""), "no item with an empty name is stored").toHaveLength(0);
    });
  }
});
