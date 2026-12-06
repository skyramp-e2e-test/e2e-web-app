// Item names unique to a run, of an exact length, for the item-name limit tests.
// Every name starts with "tb-nl-" so items these tests leave behind can be found.
let counter = 0;

export function uniqueName(length: number): string {
  counter += 1;
  const tag = `tb-nl-${Date.now().toString(36)}-${process.pid.toString(36)}-${counter}-`;
  if (tag.length > length) throw new Error(`a ${length}-character name cannot hold the tag ${tag}`);
  return tag.padEnd(length, "a");
}
