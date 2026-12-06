// Run-unique item names of an exact length, for the item name limit tests.
let counter = 0;

/** A name of exactly `length` characters that starts with a token unique to this run and call. */
export function uniqueItemName(length: number, fill = "n"): string {
  counter += 1;
  const token = `t${Date.now().toString(36)}${process.pid.toString(36)}${counter}-`;
  if (token.length > length) throw new Error(`length ${length} is shorter than the unique token`);
  return token + fill.repeat(length - token.length);
}
