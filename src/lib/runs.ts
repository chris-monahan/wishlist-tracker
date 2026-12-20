/**
 * How many items in a row match, starting from this one. Nothing if this one
 * does not match, or if the run it belongs to began earlier: so that going
 * down a list, each run is counted once, where it starts.
 */
export function runFrom<T>(all: T[], index: number, matches: (item: T) => boolean): number {
  if (!matches(all[index]) || (index > 0 && matches(all[index - 1]))) return 0;
  let end = index;
  while (end < all.length && matches(all[end])) end += 1;
  return end - index;
}
