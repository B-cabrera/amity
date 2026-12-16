import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INTEREST_CATEGORIES, STYLE_TRAITS } from './catalog.ts';

const migration = readFileSync(
  new URL('../migrations/0003_profile_catalog.sql', import.meta.url),
  'utf8',
);
type Row = { slug: string; name: string };
const categories: readonly Row[] = INTEREST_CATEGORIES;
const interests: readonly Row[] = INTEREST_CATEGORIES.flatMap(
  (category): readonly Row[] => category.interests,
);
const traits: readonly Row[] = STYLE_TRAITS;
const everything = [...categories, ...interests, ...traits];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe('seed catalog', () => {
  it('has unique, url-safe slugs', () => {
    for (const list of [categories, interests, traits]) {
      const slugs = list.map((item) => item.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const slug of slugs) expect(slug).toMatch(SLUG);
    }
  });

  it('fits the column sizes', () => {
    for (const item of everything) {
      expect(item.slug.length).toBeLessThanOrEqual(40);
      expect(item.name.length).toBeLessThanOrEqual(40);
    }
  });

  it('is exactly what the migration seeds', () => {
    const seeded = (slug: string) => migration.includes(`('${slug}', `);
    for (const item of everything) {
      expect(seeded(item.slug), item.slug).toBe(true);
    }
    const rows = migration.match(/^ {2}\('[a-z0-9-]+', /gm) ?? [];
    expect(rows).toHaveLength(everything.length);
  });
});
