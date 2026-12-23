/**
 * The reveal: who picked each other once a pod ends. Pure, so the job and its tests share it.
 * Ids are compared as strings; for lowercase uuids that is the same order as Postgres's uuid order,
 * which the connections_ordered_pair check uses.
 */

export interface Pick {
  pickerId: string;
  pickedId: string;
}

export type Pair = [userAId: string, userBId: string];

export interface Reveal {
  /** One per mutual pick, ordered so userAId < userBId, sorted. */
  connections: { userAId: string; userBId: string }[];
  /** Every largest set of 3+ in which every pair is mutual; each sorted, the list sorted. */
  groups: string[][];
}

/** Mutual picks among `eligible`: both picked each other, and both are eligible. */
export function mutualPairs(eligible: readonly string[], picks: readonly Pick[]): Pair[] {
  const allowed = new Set(eligible);
  const picked = new Set(picks.map((p) => `${p.pickerId}\n${p.pickedId}`));
  const pairs: Pair[] = [];
  for (const { pickerId, pickedId } of picks) {
    if (pickerId >= pickedId) continue; // count each pair once, from its smaller id
    if (!allowed.has(pickerId) || !allowed.has(pickedId)) continue;
    if (picked.has(`${pickedId}\n${pickerId}`)) pairs.push([pickerId, pickedId]);
  }
  return dedupe(pairs).sort(compareLists);
}

/**
 * Maximal cliques of 3+ in the mutual-pick graph (Bron–Kerbosch with pivoting). A pod has at most 6
 * members, so this is tiny.
 */
export function maximalGroups(pairs: readonly Pair[]): string[][] {
  const neighbors = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!neighbors.has(a)) neighbors.set(a, new Set());
    neighbors.get(a)!.add(b);
  };
  for (const [a, b] of pairs) {
    link(a, b);
    link(b, a);
  }

  const cliques: string[][] = [];
  const expand = (clique: string[], candidates: Set<string>, done: Set<string>) => {
    if (candidates.size === 0 && done.size === 0) {
      if (clique.length >= 3) cliques.push([...clique].sort());
      return;
    }
    const pivot = [...candidates, ...done].reduce((best, v) =>
      neighbors.get(v)!.size > neighbors.get(best)!.size ? v : best,
    );
    for (const v of [...candidates]) {
      if (neighbors.get(pivot)!.has(v)) continue;
      const vn = neighbors.get(v)!;
      expand(
        [...clique, v],
        new Set([...candidates].filter((u) => vn.has(u))),
        new Set([...done].filter((u) => vn.has(u))),
      );
      candidates.delete(v);
      done.add(v);
    }
  };
  expand([], new Set(neighbors.keys()), new Set());
  return cliques.sort(compareLists);
}

export function planReveal(eligible: readonly string[], picks: readonly Pick[]): Reveal {
  const pairs = mutualPairs(eligible, picks);
  return {
    connections: pairs.map(([userAId, userBId]) => ({ userAId, userBId })),
    groups: maximalGroups(pairs),
  };
}

function dedupe(pairs: Pair[]): Pair[] {
  const seen = new Set<string>();
  return pairs.filter(([a, b]) => {
    const key = `${a}\n${b}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function compareLists(a: readonly string[], b: readonly string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return a.length - b.length;
}
