// Item names for the item-name limit tests (EWA-10): each is unique to the run, so a test finds what it sent
// among items other tests or earlier runs left, and of an exact length in characters.

const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The limit EWA-10 AC1 sets on an item name, in characters. */
export const NAME_LIMIT = 60;

/** A unique name of exactly `length` characters, starting with `prefix` and `tag`, padded with "a". */
export function uniqueName(prefix: string, tag: string, length: number): string {
  const head = `${prefix}${runId}-${tag}-`;
  if (head.length > length) throw new Error(`name head "${head}" is longer than ${length}`);
  return head.padEnd(length, 'a');
}

/** Matches an error message that names the 60-character limit. */
export const STATES_LIMIT = new RegExp(`\\b${NAME_LIMIT}\\b`);
