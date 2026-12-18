import { NEIGHBORHOODS, REGIONS, type Neighborhood, type Region } from '@amity/validation';

export type NeighborhoodSection = { title: Region; data: Neighborhood[] };

/** Lowercase, accents removed, whitespace collapsed: "  Fremönt  " and "fremont" compare equal. */
export function normalizeSearchText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Neighborhoods matching the query by name or city, grouped by region in `REGIONS` order. */
export function searchNeighborhoods(
  query: string,
  neighborhoods: readonly Neighborhood[] = NEIGHBORHOODS,
): NeighborhoodSection[] {
  const needle = normalizeSearchText(query);
  const matches = neighborhoods.filter(
    (n) =>
      needle === '' ||
      normalizeSearchText(n.name).includes(needle) ||
      normalizeSearchText(n.city).includes(needle),
  );

  return REGIONS.map((title) => ({
    title,
    data: matches.filter((n) => n.region === title),
  })).filter((section) => section.data.length > 0);
}

/** The name, plus the city when it differs: "Vashon Island · Vashon". */
export function neighborhoodLabel({ name, city }: Pick<Neighborhood, 'name' | 'city'>): string {
  return city === name ? name : `${name} · ${city}`;
}
