import { readFileSync } from 'node:fs';
import type { Energy, Entrant, Gender } from '../../src/matching/types.ts';

export type Rng = () => number;

/** mulberry32: small seeded PRNG so runs are reproducible. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(rng: Rng, items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((sum, [, w]) => sum + w, 0);
  let r = rng() * total;
  for (const [item, w] of items) {
    r -= w;
    if (r <= 0) return item;
  }
  return items[items.length - 1][0];
}

export interface Interest {
  slug: string;
  category: string;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Reads categories ("### 🌲 Outdoors") and their "A · B · C" interest lines. */
export function loadInterests(path: string): Interest[] {
  const interests: Interest[] = [];
  let category: string | undefined;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const heading = line.match(/^###\s+\S+\s+(.+)$/);
    if (heading) {
      category = slugify(heading[1]);
    } else if (category && line.includes(' · ')) {
      for (const name of line.split(' · ')) {
        interests.push({ slug: slugify(name), category });
      }
      category = undefined;
    }
  }
  const slugs = new Set(interests.map((i) => i.slug));
  if (slugs.size !== interests.length) throw new Error('Duplicate interest slugs in INTERESTS.md');
  return interests;
}

// Assumed beta demographics: friend apps tend to skew young and female.
const AGE_BANDS: readonly (readonly [readonly [number, number], number])[] = [
  [[18, 21], 8],
  [[22, 25], 20],
  [[26, 29], 25],
  [[30, 34], 22],
  [[35, 44], 17],
  [[45, 60], 8],
];

const ENERGIES: readonly (readonly [Energy, number])[] = [
  ['outgoing', 30],
  ['in_between', 45],
  ['warm_up', 25],
];

const STYLE_TRAITS = [
  'planner',
  'spontaneous',
  'night-owl',
  'early-bird',
  'homebody',
  'always-out',
  'funny',
  'good-listener',
  'competitive',
  'creative',
  'chill',
];

const GENDERS = [
  ['woman', 55],
  ['man', 40],
  ['nonbinary', 5],
] as const;

// Everett and Tacoma sit outside the ~25 mi radius from central Seattle.
const NEIGHBORHOODS = [
  { name: 'Capitol Hill', lat: 47.6205, lng: -122.3212, weight: 10 },
  { name: 'Ballard', lat: 47.6687, lng: -122.3842, weight: 8 },
  { name: 'Fremont', lat: 47.6513, lng: -122.3501, weight: 6 },
  { name: 'U District', lat: 47.6615, lng: -122.3132, weight: 7 },
  { name: 'South Lake Union', lat: 47.6264, lng: -122.3366, weight: 6 },
  { name: 'Queen Anne', lat: 47.6372, lng: -122.3571, weight: 5 },
  { name: 'West Seattle', lat: 47.5667, lng: -122.3868, weight: 4 },
  { name: 'Beacon Hill', lat: 47.5681, lng: -122.3087, weight: 3 },
  { name: 'Green Lake', lat: 47.6798, lng: -122.3255, weight: 4 },
  { name: 'Bellevue', lat: 47.6101, lng: -122.2015, weight: 6 },
  { name: 'Redmond', lat: 47.674, lng: -122.1215, weight: 4 },
  { name: 'Kirkland', lat: 47.6769, lng: -122.206, weight: 3 },
  { name: 'Renton', lat: 47.4829, lng: -122.2171, weight: 2 },
  { name: 'Everett', lat: 47.9789, lng: -122.2021, weight: 2 },
  { name: 'Tacoma', lat: 47.2529, lng: -122.4443, weight: 2 },
];

export interface GenerateOptions {
  /** Share of users who follow the "5+ interests" nudge (0–1). */
  nudge: number;
  /**
   * How concentrated picks are on popular interests. The most popular interest is about
   * e^spread times as likely as the least. Popular-first ordering raises this.
   */
  spread: number;
}

export function generateEntrants(
  count: number,
  interests: Interest[],
  rng: Rng,
  { nudge, spread }: GenerateOptions,
): Entrant[] {
  // Popularity: a few interests (coffee, hiking…) are much more common than niche ones.
  const popularity = interests.map((i) => [i, Math.exp(rng() * spread)] as const);
  const categoryOf = new Map(interests.map((i) => [i.slug, i.category]));

  return Array.from({ length: count }, (_, n): Entrant => {
    const [lo, hi] = pickWeighted(rng, AGE_BANDS);
    const age = lo + Math.floor(rng() * (hi - lo + 1));
    const gender: Gender = pickWeighted(rng, GENDERS);

    const r = rng();
    const openTo = new Set<Gender>(
      r < 0.7 ? ['woman', 'man', 'nonbinary'] : r < 0.9 ? [gender] : [gender, 'nonbinary'],
    );

    // 3–10 skewed toward fewer; nudged users pick 5–10.
    const followsNudge = rng() < nudge;
    const skewed = rng() * rng();
    const interestCount = followsNudge ? 5 + Math.floor(skewed * 6) : 3 + Math.floor(skewed * 8);
    const picked = new Set<string>();
    while (picked.size < interestCount) picked.add(pickWeighted(rng, popularity).slug);

    const energy = pickWeighted(rng, ENERGIES);
    const traitCount = 1 + Math.floor(rng() * 3);
    const traits = new Set<string>();
    while (traits.size < traitCount)
      traits.add(STYLE_TRAITS[Math.floor(rng() * STYLE_TRAITS.length)]);

    const home = pickWeighted(
      rng,
      NEIGHBORHOODS.map((h) => [h, h.weight] as const),
    );

    return {
      id: `u${n}`,
      age,
      gender,
      openTo,
      interests: picked,
      categories: new Set([...picked].map((s) => categoryOf.get(s)!)),
      energy,
      traits,
      neighborhood: home.name,
      // Jitter within ~2 km so neighbors aren't identical points.
      lat: home.lat + (rng() - 0.5) * 0.03,
      lng: home.lng + (rng() - 0.5) * 0.04,
      priority: rng() < 0.1 ? 1 : 0,
      excluded: new Set(),
    };
  });
}
