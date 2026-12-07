// Item names for the EWA-10 name-limit tests: unique to the run, of an exact length.
// Each starts with "e10-" so the items these tests leave in the app can be found.
let counter = 0;

export function itemNameOfLength(length: number): string {
  counter += 1;
  const id = `e10-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}${counter}-`;
  if (length < id.length) throw new Error(`length ${length} is shorter than the unique prefix`);
  return (id + 'x'.repeat(length)).slice(0, length);
}
