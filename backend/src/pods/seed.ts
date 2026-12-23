/** A stable 32-bit hash (FNV-1a) of a string, so choices made from a pod id don't change between runs. */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** One item of a non-empty list, chosen by the seed. */
export function pickBySeed<T>(items: readonly T[], seed: string): T {
  if (items.length === 0) throw new Error('pickBySeed needs at least one item');
  return items[hashSeed(seed) % items.length];
}
