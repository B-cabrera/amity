import { describe, expect, it } from 'vitest';
import { configs } from '../matching/config.ts';
import type { Entrant, MatchResult, Pod } from '../matching/types.ts';
import { GENERIC_INTROS, introPromptFor } from '../pods/introPrompt.ts';
import { headlineNames, passIndex, planDrop, podCity, type Catalog } from './plan.ts';

const config = configs.original;

const catalog: Catalog = {
  interests: [
    { id: 1, slug: 'hiking', name: 'Hiking' },
    { id: 2, slug: 'coffee', name: 'Coffee' },
    { id: 3, slug: 'board-games', name: 'Board games' },
  ],
  categories: [{ slug: 'outdoors', name: 'Outdoors' }],
  traits: [
    { slug: 'night-owl', name: 'Night owl' },
    { slug: 'funny', name: 'Funny' },
  ],
};

const entrant = (id: string, overrides: Partial<Entrant> = {}): Entrant => ({
  id,
  age: 27,
  gender: 'woman',
  openTo: new Set(['woman', 'man', 'nonbinary']),
  interests: new Set(),
  categories: new Set(),
  energy: 'in_between',
  traits: new Set(),
  city: 'Seattle',
  lat: 47.6,
  lng: -122.3,
  priority: 0,
  excluded: new Set(),
  ...overrides,
});

const pod = (members: Entrant[], overrides: Partial<Pod> = {}): Pod => ({
  members,
  pass: config.passes[0].name,
  commonInterests: [],
  commonCategories: [],
  commonTraits: [],
  ...overrides,
});

const counter = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe('passIndex', () => {
  it('is the 1-based position of the pass in the config', () => {
    expect(config.passes.map((p) => passIndex(config, p.name))).toEqual([1, 2, 3, 4, 5]);
  });
  it('throws on a pass the config does not have', () => {
    expect(() => passIndex(config, 'P9 (made up)')).toThrow(/unknown pass/);
  });
});

describe('headlineNames', () => {
  it('pluralizes noun traits and lowercases the rest', () => {
    const names = headlineNames(catalog);
    expect(names.traits.get('night-owl')).toBe('night owls');
    expect(names.traits.get('funny')).toBe('funny');
    expect(names.area).toBe('the Seattle area');
  });
});

describe('podCity', () => {
  it('is the shared city, else the area', () => {
    expect(podCity(pod([entrant('a'), entrant('b')]))).toBe('Seattle');
    expect(podCity(pod([entrant('a'), entrant('b', { city: 'Bellevue' })]))).toBe('Seattle area');
  });
});

describe('planDrop', () => {
  const a = entrant('a', { priority: 1, openTo: new Set(['nonbinary', 'woman']) });
  const b = entrant('b');
  const c = entrant('c', { city: 'Bellevue' });
  const d = entrant('d');
  const e = entrant('e');
  const f = entrant('f');
  const g = entrant('g', { gender: 'man', openTo: new Set(['man']), priority: 1 });

  const result: MatchResult = {
    pods: [
      pod([a, b, c], {
        pass: 'P3 (1+ interest)',
        commonInterests: ['hiking', 'coffee', 'retired-interest'],
      }),
      pod([d, e, f], {
        pass: 'P5 (wildcard)',
        commonTraits: ['night-owl', 'funny'],
      }),
    ],
    unmatched: [g],
  };

  const plan = planDrop(result, config, catalog, counter());

  it('writes an entry for every entrant with their status, priority and open-to', () => {
    expect(plan.entries).toEqual([
      { userId: 'a', openToGenders: ['woman', 'nonbinary'], priority: 1, status: 'matched' },
      ...['b', 'c', 'd', 'e', 'f'].map((userId) => ({
        userId,
        openToGenders: ['woman', 'man', 'nonbinary'],
        priority: 0,
        status: 'matched',
      })),
      { userId: 'g', openToGenders: ['man'], priority: 1, status: 'unmatched' },
    ]);
  });

  it('plans each pod with its conversation, members, pass, city and headline', () => {
    expect(plan.pods).toEqual([
      {
        id: 'id-1',
        conversationId: 'id-2',
        city: 'Seattle area',
        pass: 3,
        headline: 'You all like Hiking, Coffee and retired-interest!',
        introPrompt: introPromptFor({
          seed: 'id-1',
          overlap: 'interests',
          interests: ['Hiking', 'Coffee'],
          categories: [],
        }),
        memberIds: ['a', 'b', 'c'],
        // a slug missing from the catalog has no row to point at
        interestIds: [1, 2],
      },
      {
        id: 'id-3',
        conversationId: 'id-4',
        city: 'Seattle',
        pass: 5,
        headline: "You're all night owls and funny.",
        introPrompt: expect.toBeOneOf([...GENERIC_INTROS]),
        memberIds: ['d', 'e', 'f'],
        interestIds: [],
      },
    ]);
  });

  it('asks interest pods about a shared interest by its display name', () => {
    expect(plan.pods[0].introPrompt).toMatch(/hiking|coffee/);
  });

  it('asks category-only pods about the shared category', () => {
    const planned = planDrop(
      {
        pods: [pod([a, b, c], { pass: 'P4 (category)', commonCategories: ['outdoors'] })],
        unmatched: [],
      },
      config,
      catalog,
      counter(),
    );
    expect(planned.pods[0].introPrompt).toMatch(/outdoors/);
  });

  it('reports counts and pods per pass', () => {
    expect(plan.stats).toEqual({
      entrants: 7,
      matched: 6,
      unmatched: 1,
      podsPerPass: {
        'P1 (3+ interests)': 0,
        'P2 (2+ interests)': 0,
        'P3 (1+ interest)': 1,
        'P4 (category)': 0,
        'P5 (wildcard)': 1,
      },
    });
  });

  it('handles a drop with nobody in it', () => {
    const empty = planDrop({ pods: [], unmatched: [] }, config, catalog, counter());
    expect(empty.entries).toEqual([]);
    expect(empty.pods).toEqual([]);
    expect(empty.stats).toMatchObject({ entrants: 0, matched: 0, unmatched: 0 });
  });

  it('makes unique uuids by default', () => {
    const planned = planDrop(result, config, catalog);
    const ids = planned.pods.flatMap((p) => [p.id, p.conversationId]);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
