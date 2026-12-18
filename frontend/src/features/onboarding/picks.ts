import {
  INTERESTS_MAX,
  INTERESTS_MIN,
  INTERESTS_SUGGESTED,
  STYLE_TRAITS_MAX,
  STYLE_TRAITS_MIN,
  type CatalogItem,
  type EnergyLevel,
} from '@amity/validation';

/** How many interests a category shows before "Show all"; they come most popular first. */
export const INTERESTS_PREVIEW = 6;

export const INTERESTS_NUDGE = `People with ${INTERESTS_SUGGESTED}+ interests get better pods`;

export const ENERGY_OPTIONS: { value: EnergyLevel; label: string }[] = [
  { value: 'outgoing', label: 'Outgoing' },
  { value: 'in_between', label: 'In between' },
  { value: 'warm_up', label: 'Takes a minute to warm up' },
];

/** Adds or removes `slug`. Adding past `max` changes nothing. */
export function togglePick(picked: readonly string[], slug: string, max: number): string[] {
  if (picked.includes(slug)) return picked.filter((s) => s !== slug);
  if (picked.length >= max) return [...picked];
  return [...picked, slug];
}

/** Unpicked choices are disabled once `max` are picked, so picks can still be removed. */
export const isPickDisabled = (picked: readonly string[], slug: string, max: number) =>
  !picked.includes(slug) && picked.length >= max;

/** Drops saved picks that are no longer offered, e.g. a retired interest. */
export const availablePicks = (picked: readonly string[], offered: Iterable<string>) => {
  const offeredSet = new Set(offered);
  return picked.filter((slug) => offeredSet.has(slug));
};

/**
 * A collapsed category shows its first few interests, plus any picked ones further down
 * so a prefilled pick never hides behind "Show all".
 */
export function visibleInterests<T extends CatalogItem>(
  interests: readonly T[],
  picked: readonly string[],
  expanded: boolean,
): T[] {
  if (expanded) return [...interests];
  return interests.filter((item, index) => index < INTERESTS_PREVIEW || picked.includes(item.slug));
}

export const interestsNudge = (count: number) =>
  count < INTERESTS_SUGGESTED ? INTERESTS_NUDGE : null;

export const canContinueInterests = (count: number) =>
  count >= INTERESTS_MIN && count <= INTERESTS_MAX;

export const canContinueTraits = (energy: EnergyLevel | null, traitCount: number) =>
  energy !== null && traitCount >= STYLE_TRAITS_MIN && traitCount <= STYLE_TRAITS_MAX;
