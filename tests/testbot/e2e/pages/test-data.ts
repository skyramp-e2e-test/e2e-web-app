/** Where the app's pages are served. */
export const appUrl =
  process.env.SKYRAMP_TEST_SERVICE_URL_UI || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

/**
 * A marker unique to this run for item names. Every item the items-hover tests create holds "tbhover-",
 * so .skyramp/cleanup/delete-hover-items.sh can find and remove them (the app has no item delete API).
 */
export function uniqueMarker(): string {
  return `tbhover-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
