import type { MatchConfig } from './types.ts';

const shared: Omit<MatchConfig, 'ageGaps'> = {
  podSize: { min: 3, target: 4, max: 6 },
  maxDistanceKm: 40, // ~25 mi
  passes: [
    { name: 'P1 (3+ interests)', overlap: { kind: 'interests', min: 3 } },
    { name: 'P2 (2+ interests)', overlap: { kind: 'interests', min: 2 } },
    { name: 'P3 (1+ interest)', overlap: { kind: 'interests', min: 1 } },
    { name: 'P4 (category)', overlap: { kind: 'category' } },
    // Safety and age filters still apply; headline falls back to age + neighborhood.
    { name: 'P5 (wildcard)', overlap: { kind: 'none' } },
  ],
  score: { perInterest: 3, perCategory: 1, categoryCap: 3, perTrait: 1 },
  energyFilter: true,
  fillPods: true,
};

export const configs = {
  original: {
    ...shared,
    ageGaps: [
      { minYoungestAge: 18, maxGap: 4 },
      { minYoungestAge: 25, maxGap: 6 },
      { minYoungestAge: 35, maxGap: 10 },
    ],
  },
  /** Wider age gaps, kept for comparison in the simulation. */
  relaxed: {
    ...shared,
    ageGaps: [
      { minYoungestAge: 18, maxGap: 5 },
      { minYoungestAge: 25, maxGap: 8 },
      { minYoungestAge: 35, maxGap: 12 },
    ],
  },
  /** Without the fill step, for comparison in the simulation. */
  noFill: {
    ...shared,
    fillPods: false,
    ageGaps: [
      { minYoungestAge: 18, maxGap: 4 },
      { minYoungestAge: 25, maxGap: 6 },
      { minYoungestAge: 35, maxGap: 10 },
    ],
  },
} satisfies Record<string, MatchConfig>;

export type ConfigName = keyof typeof configs;
