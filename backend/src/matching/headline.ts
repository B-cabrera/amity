import type { Pod } from './types.ts';

export interface HeadlineNames {
  interests: ReadonlyMap<string, string>;
  categories: ReadonlyMap<string, string>;
  /** Plural display names, e.g. "night owls". */
  traits: ReadonlyMap<string, string>;
  /** Fallback when members are spread across neighborhoods. */
  city: string;
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "your late 20s" when everyone is in the same third of a decade, "your 20s" within a decade, else "22–27". */
export function agePhrase(ages: number[]): string {
  const min = Math.min(...ages);
  const max = Math.max(...ages);
  const decade = Math.floor(min / 10) * 10;
  if (Math.floor(max / 10) * 10 !== decade) return `${min}–${max}`;

  const third = (age: number) => Math.min(2, Math.floor((age % 10) / 3.34));
  if (third(min) === third(max)) {
    return `your ${['early', 'mid', 'late'][third(min)]} ${decade}s`;
  }
  return `your ${decade}s`;
}

/** "in Ballard" if everyone shares it, "around Ballard" for a majority, else "around {city}". */
export function placePhrase(neighborhoods: string[], city: string): string {
  const counts = new Map<string, number>();
  for (const n of neighborhoods) counts.set(n, (counts.get(n) ?? 0) + 1);
  const [top, count] = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (count === neighborhoods.length) return `in ${top}`;
  if (count > neighborhoods.length / 2) return `around ${top}`;
  return `around ${city}`;
}

export function podHeadline(pod: Pod, names: HeadlineNames): string {
  if (pod.commonInterests.length > 0) {
    const shown = pod.commonInterests.slice(0, 3).map((s) => names.interests.get(s) ?? s);
    return `You all like ${list(shown)}!`;
  }
  if (pod.commonCategories.length > 0) {
    return `You're all into ${names.categories.get(pod.commonCategories[0]) ?? pod.commonCategories[0]}!`;
  }

  if (pod.commonTraits.length > 0) {
    const shown = pod.commonTraits.slice(0, 2).map((s) => names.traits.get(s) ?? s);
    return `You're all ${list(shown)}.`;
  }

  const ages = pod.members.map((m) => m.age);
  const place = placePhrase(
    pod.members.map((m) => m.neighborhood),
    names.city,
  );
  const age = agePhrase(ages);
  return age.startsWith('your')
    ? `You're all in ${age}, ${place}.`
    : `You're all ${age}, ${place}.`;
}
