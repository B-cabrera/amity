import type { EnergyLevel, Gender } from '@amity/validation';

export type { Gender };
export type Energy = EnergyLevel;

export interface Entrant {
  id: string;
  age: number;
  /** The group the user is matched as (self-describers choose one). */
  gender: Gender;
  /** Genders the user is open to meeting this round. Always includes their own. */
  openTo: ReadonlySet<Gender>;
  interests: ReadonlySet<string>;
  /** Categories of the user's interests, precomputed by the caller. */
  categories: ReadonlySet<string>;
  energy: Energy;
  /** Style trait slugs. */
  traits: ReadonlySet<string>;
  /** City shown in pod headlines. Neighborhoods are never shown to other users. */
  city: string;
  lat: number;
  lng: number;
  /** Higher seeds pods first (e.g. unmatched last drop, or abandoned by their pod). */
  priority: number;
  /** Blocked users, recent podmates and existing connections. Checked in both directions. */
  excluded: ReadonlySet<string>;
}

export interface AgeGapRule {
  /** Applies when the youngest pod member is at least this age. */
  minYoungestAge: number;
  maxGap: number;
}

/** What every pod member must have in common for a pass to place them together. */
export type Overlap = { kind: 'interests'; min: number } | { kind: 'category' } | { kind: 'none' };

export interface Pass {
  name: string;
  overlap: Overlap;
}

export interface MatchConfig {
  podSize: { min: number; target: number; max: number };
  /** Sorted by minYoungestAge ascending. */
  ageGaps: AgeGapRule[];
  maxDistanceKm: number;
  passes: Pass[];
  score: { perInterest: number; perCategory: number; categoryCap: number; perTrait: number };
  /** Keep "outgoing" and "warm_up" members apart, except in the wildcard pass and fill. */
  energyFilter: boolean;
  /** After all passes, let leftovers join pods that have room. */
  fillPods: boolean;
}

export interface Pod {
  members: Entrant[];
  pass: string;
  commonInterests: string[];
  commonCategories: string[];
  commonTraits: string[];
}

export interface MatchResult {
  pods: Pod[];
  unmatched: Entrant[];
}
