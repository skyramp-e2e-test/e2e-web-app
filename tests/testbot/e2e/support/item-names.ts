// Item names for the EWA-10 name-limit tests. Every name starts with "ewa10-" so leftover items can be found
// (the app has no route to delete an item) and is unique to the run, so parallel runs do not see each other's items.

/** The item-name limit EWA-10 AC1 sets. */
export const NAME_LIMIT = 60;

/** A run-unique item name of exactly `length` characters, starting with "ewa10-<tag>-". */
export function uniqueItemName(tag: string, length: number): string {
  const prefix = `ewa10-${tag}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}-`;
  if (prefix.length > length) return prefix.slice(0, length);
  return prefix.padEnd(length, "x");
}
