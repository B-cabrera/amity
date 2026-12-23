import type { Gender } from '@amity/validation';
import { podHeadline, type HeadlineNames } from '../matching/headline.ts';
import { introPromptFor } from '../pods/introPrompt.ts';
import type { Entrant, MatchConfig, MatchResult, Pod } from '../matching/types.ts';

/** Pods whose members don't all share a city show this instead. */
export const AREA = 'Seattle area';

/** The lookup tables the headline, intro prompt and pod_interests need. */
export interface Catalog {
  interests: { id: number; slug: string; name: string }[];
  categories: { slug: string; name: string }[];
  traits: { slug: string; name: string }[];
}

export interface DropStats {
  entrants: number;
  matched: number;
  unmatched: number;
  /** Pods formed per pass, by pass name, in pass order. */
  podsPerPass: Record<string, number>;
}

export interface PlannedPod {
  id: string;
  conversationId: string;
  city: string;
  pass: number;
  headline: string;
  introPrompt: string;
  memberIds: string[];
  interestIds: number[];
}

export interface DropPlan {
  entries: {
    userId: string;
    openToGenders: Gender[];
    priority: number;
    status: 'matched' | 'unmatched';
  }[];
  pods: PlannedPod[];
  stats: DropStats;
}

/** The 1-based index of a pod's pass in `config.passes`, as stored in `pods.pass`. */
export function passIndex(config: MatchConfig, passName: string): number {
  const index = config.passes.findIndex((p) => p.name === passName);
  if (index < 0) throw new Error(`Pod formed by unknown pass "${passName}"`);
  return index + 1;
}

/** Plural, lowercase trait names for headlines: "Night owl" → "night owls", "Funny" stays "funny". */
const PLURAL_TRAITS: Record<string, string> = {
  planner: 'planners',
  'night-owl': 'night owls',
  'early-bird': 'early birds',
  homebody: 'homebodies',
  'good-listener': 'good listeners',
};

export function headlineNames(catalog: Catalog): HeadlineNames {
  return {
    interests: new Map(catalog.interests.map((i) => [i.slug, i.name])),
    categories: new Map(catalog.categories.map((c) => [c.slug, c.name])),
    traits: new Map(
      catalog.traits.map((t) => [t.slug, PLURAL_TRAITS[t.slug] ?? t.name.toLowerCase()]),
    ),
    area: `the ${AREA}`,
  };
}

/** The city every member shares, else the area. */
export function podCity(pod: Pod): string {
  const cities = new Set(pod.members.map((m) => m.city));
  return cities.size === 1 ? [...cities][0] : AREA;
}

const GENDER_ORDER: Gender[] = ['woman', 'man', 'nonbinary'];
const openToList = (entrant: Entrant) => GENDER_ORDER.filter((g) => entrant.openTo.has(g));

/** Every row the drop writes, from the matcher's result. Pure; `newId` makes the uuids. */
export function planDrop(
  result: MatchResult,
  config: MatchConfig,
  catalog: Catalog,
  newId: () => string = () => crypto.randomUUID(),
): DropPlan {
  const names = headlineNames(catalog);
  const interestIds = new Map(catalog.interests.map((i) => [i.slug, i.id]));
  const namesOf = (slugs: string[], lookup: ReadonlyMap<string, string>) =>
    slugs.flatMap((slug) => {
      const name = lookup.get(slug);
      return name === undefined ? [] : [name];
    });

  const entry = (entrant: Entrant, status: 'matched' | 'unmatched') => ({
    userId: entrant.id,
    openToGenders: openToList(entrant),
    priority: entrant.priority,
    status,
  });

  const podsPerPass: Record<string, number> = Object.fromEntries(
    config.passes.map((p) => [p.name, 0]),
  );
  const pods = result.pods.map((pod): PlannedPod => {
    const pass = passIndex(config, pod.pass);
    podsPerPass[pod.pass] += 1;
    const id = newId();
    return {
      id,
      conversationId: newId(),
      city: podCity(pod),
      pass,
      headline: podHeadline(pod, names),
      introPrompt: introPromptFor({
        seed: id,
        overlap: config.passes[pass - 1].overlap.kind,
        interests: namesOf(pod.commonInterests, names.interests),
        categories: namesOf(pod.commonCategories, names.categories),
      }),
      memberIds: pod.members.map((m) => m.id),
      interestIds: pod.commonInterests.flatMap((slug) => {
        const id = interestIds.get(slug);
        return id === undefined ? [] : [id];
      }),
    };
  });

  const matched = result.pods.flatMap((p) => p.members);
  return {
    entries: [
      ...matched.map((m) => entry(m, 'matched')),
      ...result.unmatched.map((m) => entry(m, 'unmatched')),
    ],
    pods,
    stats: {
      entrants: matched.length + result.unmatched.length,
      matched: matched.length,
      unmatched: result.unmatched.length,
      podsPerPass,
    },
  };
}
