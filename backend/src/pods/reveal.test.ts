import { describe, expect, it } from 'vitest';
import { maximalGroups, mutualPairs, planReveal, type Pair, type Pick } from './reveal.ts';

/** Both directions of each pair, as picks. */
const mutual = (...pairs: string[]): Pick[] =>
  pairs.flatMap((pair) => {
    const [a, b] = pair.split('');
    return [
      { pickerId: a, pickedId: b },
      { pickerId: b, pickedId: a },
    ];
  });

const oneWay = (picker: string, picked: string): Pick => ({ pickerId: picker, pickedId: picked });

const pairsOf = (...pairs: string[]): Pair[] => pairs.map((p) => [p[0], p[1]] as Pair);

describe('mutualPairs', () => {
  it('keeps only pairs who picked each other, ordered smaller id first', () => {
    const picks = [...mutual('ba'), oneWay('a', 'c'), oneWay('d', 'b'), ...mutual('dc')];
    expect(mutualPairs(['a', 'b', 'c', 'd'], picks)).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('ignores picks involving members who are not eligible', () => {
    expect(mutualPairs(['a', 'b'], mutual('ab', 'ac', 'bc'))).toEqual([['a', 'b']]);
  });

  it('counts a pair once even if a pick appears twice', () => {
    expect(mutualPairs(['a', 'b'], [...mutual('ab'), oneWay('a', 'b')])).toEqual([['a', 'b']]);
  });

  it('is empty when nobody picks', () => {
    expect(mutualPairs(['a', 'b', 'c'], [])).toEqual([]);
  });
});

describe('maximalGroups', () => {
  it('makes no group from pairs alone', () => {
    expect(maximalGroups(pairsOf('ab', 'bc'))).toEqual([]);
  });

  it('makes a group of three from a triangle', () => {
    expect(maximalGroups(pairsOf('ab', 'bc', 'ac'))).toEqual([['a', 'b', 'c']]);
  });

  it('makes one group of four, not four groups of three, when all four are mutual', () => {
    expect(maximalGroups(pairsOf('ab', 'ac', 'ad', 'bc', 'bd', 'cd'))).toEqual([
      ['a', 'b', 'c', 'd'],
    ]);
  });

  it('makes two groups from overlapping triangles that are not one clique', () => {
    // {a,b,c} and {a,b,d}; c and d did not pick each other
    expect(maximalGroups(pairsOf('ab', 'ac', 'bc', 'ad', 'bd'))).toEqual([
      ['a', 'b', 'c'],
      ['a', 'b', 'd'],
    ]);
  });

  it('finds disjoint triangles in a pod of six', () => {
    expect(maximalGroups(pairsOf('ab', 'bc', 'ac', 'de', 'ef', 'df', 'cd'))).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e', 'f'],
    ]);
  });

  it('makes one group of six when everyone is mutual', () => {
    const ids = 'abcdef'.split('');
    const all = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b] as Pair));
    expect(maximalGroups(all)).toEqual([ids]);
  });

  it('matches brute force on every graph of five members', () => {
    const ids = 'abcde'.split('');
    const edges = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b] as Pair));
    for (let mask = 0; mask < 1 << edges.length; mask++) {
      const pairs = edges.filter((_, i) => mask & (1 << i));
      expect(maximalGroups(pairs)).toEqual(bruteForce(ids, pairs));
    }
  });
});

describe('planReveal', () => {
  it('reveals connections and groups among eligible members only', () => {
    // e left the pod, so the a–e pick and the would-be {a,b,e} group don't count
    const picks = mutual('ab', 'bc', 'ac', 'cd', 'ae', 'be');
    expect(planReveal(['a', 'b', 'c', 'd'], picks)).toEqual({
      connections: [
        { userAId: 'a', userBId: 'b' },
        { userAId: 'a', userBId: 'c' },
        { userAId: 'b', userBId: 'c' },
        { userAId: 'c', userBId: 'd' },
      ],
      groups: [['a', 'b', 'c']],
    });
  });

  it('orders real uuids smaller first', () => {
    const a = '0b5c1a3e-0000-4000-8000-000000000001';
    const b = 'f2a9c4d1-0000-4000-8000-000000000002';
    const { connections } = planReveal([a, b], [oneWay(b, a), oneWay(a, b)]);
    expect(connections).toEqual([{ userAId: a, userBId: b }]);
  });
});

/** Every maximal subset of 3+ in which every pair is linked, by checking all subsets. */
function bruteForce(ids: string[], pairs: Pair[]): string[][] {
  const linked = new Set(pairs.map(([a, b]) => `${a}${b}`));
  const isClique = (set: string[]) =>
    set.every((a, i) => set.slice(i + 1).every((b) => linked.has(`${a}${b}`)));
  const cliques: string[][] = [];
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const set = ids.filter((_, i) => mask & (1 << i));
    if (set.length >= 3 && isClique(set)) cliques.push(set);
  }
  const maximal = cliques.filter(
    (c) => !cliques.some((d) => d.length > c.length && c.every((x) => d.includes(x))),
  );
  return maximal.sort((x, y) => x.join().localeCompare(y.join()) || x.length - y.length);
}
