// Addresses and credentials the item tests read from the environment. Each stops with an error naming the variable
// when it is unset, so a run outside Testbot never quietly tests some other address.

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} is not set: these tests need it in the environment`);
  }
  return value;
}

/** The app's API address. */
export const apiBaseUrl = (): string => requireEnv("SKYRAMP_TEST_BASE_URL");

/** The address the app's pages are served from. */
export const uiBaseUrl = (): string => requireEnv("SKYRAMP_TEST_SERVICE_URL_UI");

/** The bearer token header for API calls, when the run supplies one. */
export function apiAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = process.env.SKYRAMP_TEST_TOKEN;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
}

/** The browser login the run supplies. */
export const uiLogin = (): { username: string; password: string } => ({
  username: requireEnv("SKYRAMP_UI_USERNAME"),
  password: requireEnv("SKYRAMP_UI_PASSWORD"),
});
