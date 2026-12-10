import { uniqueSuffix } from "@skyramp/skyramp";

/** Every item these tests create starts with this, so .skyramp/cleanup can find what a stopped run left behind. */
export const TEST_ITEM_PREFIX = "tbewa10-";

/** The app's address, read only from its variable: a default would quietly test the wrong place. */
export function appUrl(): string {
  const url = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
  if (!url) throw new Error("SKYRAMP_TEST_SERVICE_URL_APP is not set: point it at the e2e web app");
  return url.replace(/\/$/, "");
}

/** A run-unique item name of exactly `length` characters, starting with the test prefix and `tag`. */
export function itemNameOfLength(length: number, tag: string, pad = "x"): string {
  const base = uniqueSuffix(`${TEST_ITEM_PREFIX}${tag}-`) + "-" + Math.random().toString(36).slice(2, 6);
  if (base.length > length) throw new Error(`cannot build a ${length}-character name from ${base}`);
  return base.padEnd(length, pad);
}
