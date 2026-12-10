import { describe, expect, it } from 'vitest';
import { configs } from './config.ts';
import { isBalanced, match } from './matcher.ts';
import type { Entrant, Gender } from './types.ts';

const config = configs.original;
const ALL: Gender[] = ['woman', 'man', 'nonbinary'];

let nextId = 0;
function entrant(
  overrides: Partial<Omit<Entrant, 'openTo' | 'interests' | 'excluded' | 'traits'>> & {
    traits?: string[];
    openTo?: Gender[];
    interests?: string[];
    excluded?: string[];
  } = {},
): Entrant {
  const interests = overrides.interests ?? ['hiking', 'coffee', 'board-games'];
  return {
    id: overrides.id ?? `u${nextId++}`,
    age: overrides.age ?? 27,
    gender: overrides.gender ?? 'woman',
    openTo: new Set(overrides.openTo ?? ALL),
    interests: new Set(interests),
    categories: new Set(interests.map((i) => `cat-${i}`)),
    energy: overrides.energy ?? 'in_between',
    traits: new Set(overrides.traits ?? []),
    neighborhood: overrides.neighborhood ?? 'Capitol Hill',
    lat: overrides.lat ?? 47.62,
    lng: overrides.lng ?? -122.32,
    priority: overrides.priority ?? 0,
    excluded: new Set(overrides.excluded ?? []),
  };
}

const podOf = (result: ReturnType<typeof match>, id: string) =>
  result.pods.find((p) => p.members.some((m) => m.id === id));

describe('match', () => {
  it('forms a pod of the target size from compatible entrants', () => {
    const result = match([entrant(), entrant(), entrant(), entrant()], config);
    expect(result.pods).toHaveLength(1);
    expect(result.pods[0].members).toHaveLength(4);
    expect(result.pods[0].pass).toBe(config.passes[0].name);
  });

  it('never places a user with someone outside their open-to set, in either direction', () => {
    const womenOnly = entrant({ id: 'w', openTo: ['woman'] });
    const entrants = [
      womenOnly,
      entrant(),
      entrant(),
      entrant({ gender: 'man' }),
      entrant({ gender: 'man' }),
    ];
    const pod = podOf(match(entrants, config), 'w');
    expect(pod).toBeDefined();
    expect(pod?.members.every((m) => m.gender === 'woman')).toBe(true);
  });

  it('never pods excluded pairs', () => {
    const a = entrant({ id: 'a', excluded: ['b'] });
    const b = entrant({ id: 'b' });
    const result = match([a, b, entrant(), entrant(), entrant(), entrant()], config);
    expect(podOf(result, 'a')).not.toBe(podOf(result, 'b'));
  });

  it('keeps every pod within the age gap of its youngest member', () => {
    const entrants = [20, 21, 22, 23, 24, 25, 26, 27].map((age) => entrant({ age }));
    for (const pod of match(entrants, config).pods) {
      const ages = pod.members.map((m) => m.age);
      expect(Math.max(...ages) - Math.min(...ages)).toBeLessThanOrEqual(4);
    }
  });

  it('never forms a pod with a lone man or a lone woman', () => {
    const entrants = [
      ...Array.from({ length: 7 }, () => entrant()),
      ...Array.from({ length: 3 }, () => entrant({ gender: 'man' })),
    ];
    for (const pod of match(entrants, config).pods) expect(isBalanced(pod.members)).toBe(true);
  });

  it('keeps outgoing and warm-up members apart in interest passes', () => {
    const entrants = [
      ...Array.from({ length: 3 }, () => entrant({ energy: 'outgoing' })),
      ...Array.from({ length: 3 }, () => entrant({ energy: 'warm_up' })),
    ];
    const result = match(entrants, config);
    expect(result.pods).toHaveLength(2);
    for (const pod of result.pods) {
      expect(new Set(pod.members.map((m) => m.energy)).size).toBe(1);
    }
  });

  it('leaves users unmatched rather than placing them far away', () => {
    const tacoma = entrant({ id: 't', lat: 47.25, lng: -122.44 });
    const result = match([tacoma, entrant(), entrant(), entrant()], config);
    expect(result.unmatched.some((u) => u.id === 't')).toBe(true);
  });

  it('falls back to a shared category in the last pass', () => {
    const entrants = ['hiking', 'camping', 'kayaking'].map((i) => entrant({ interests: [i] }));
    for (const e of entrants) (e.categories as Set<string>).add('outdoors');
    const result = match(entrants, config);
    expect(result.pods).toHaveLength(1);
    expect(result.pods[0].commonCategories).toEqual(['outdoors']);
  });
});
