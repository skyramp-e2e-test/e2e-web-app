// Puts the items table into a known state for the Items page tests.
// The app has no endpoint that deletes an item, so emptying the table goes through the database container
// of the docker compose project the app runs in (SKYRAMP_SUT_COMPOSE_PROJECT, default skyramp-sut).
import { execFileSync } from "child_process";
import * as path from "path";

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..", "..");
const COMPOSE_PROJECT = process.env.SKYRAMP_SUT_COMPOSE_PROJECT || "skyramp-sut";

export const appUrl = (): string =>
  (process.env.SKYRAMP_TEST_SERVICE_URL_APP || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

/** Empties the items table and resets its ids, so the page starts from the empty state. */
export function emptyItems(): void {
  execFileSync(
    "docker",
    ["compose", "-p", COMPOSE_PROJECT, "-f", "docker-compose.yml", "exec", "-T", "db",
      "psql", "-U", "app", "-d", "app", "-c", "TRUNCATE items RESTART IDENTITY"],
    { cwd: REPO_ROOT, stdio: "pipe" },
  );
}

/** Stores an item through POST /api/items and returns the created record; fails unless the app answers 201. */
export async function createItem(name: string): Promise<{ id: number; name: string }> {
  const res = await fetch(`${appUrl()}/api/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (res.status !== 201) throw new Error(`POST /api/items ${JSON.stringify(name)} answered ${res.status}`);
  return res.json();
}
