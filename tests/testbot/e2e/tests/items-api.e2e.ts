// GET /api/items with no items stored: the empty list the Items page's empty-state message (EWA-8 AC1) is shown for.
// Drafted as a Skyramp contract test, then strengthened to the exact body.
import { test, SkyrampClient, checkSchema, getBaseUrl } from "@skyramp/skyramp";
import assert from "assert";
import { emptyItems } from "../support/items-store";

const URL = getBaseUrl("SKYRAMP_TEST_BASE_URL", "http://localhost:3000");

// contract test for /api/items GET
test("GET /api/items answers 200 with an empty array when no items are stored", async () => {
  emptyItems();
  // Invocation of Skyramp Client
  const client = new SkyrampClient();
  // Definition of authentication header
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }

  // Expected Response Body
  const expectedItemsGetResponseBody = `[]`;

  // Execute Request
  const itemsGetResponse = await client.sendRequest({
    url: URL,
    path: "/api/items",
    method: "GET",
    headers: headers,
  });

  assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
  assert.ok(checkSchema(itemsGetResponse, expectedItemsGetResponseBody), "schema should match");
  assert.deepStrictEqual(JSON.parse(itemsGetResponse.responseBody), [], "body is an empty JSON array");
});
