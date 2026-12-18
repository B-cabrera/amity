import { NEIGHBORHOODS, REGIONS, type Neighborhood } from '@amity/validation';
import { describe, expect, it } from 'vitest';

import { neighborhoodLabel, normalizeSearchText, searchNeighborhoods } from './neighborhoodSearch';

const make = (slug: string, name: string, city: string, region: Neighborhood['region']) => ({
  slug,
  name,
  city,
  region,
  lat: 0,
  lng: 0,
});

const sample = [
  make('southpark', 'South Park', 'Seattle', 'South Seattle'),
  make('fremont', 'Fremont', 'Seattle', 'North Seattle'),
  make('montreal-ave', 'Montréal Heights', 'Seattle', 'Central Seattle'),
  make('vashon', 'Vashon Island', 'Vashon', 'Islands'),
  make('redmond', 'Redmond', 'Redmond', 'Eastside'),
];

const slugs = (query: string) =>
  searchNeighborhoods(query, sample).flatMap((section) => section.data.map((n) => n.slug));

describe('normalizeSearchText', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(normalizeSearchText('  MONTRÉAL   Heights ')).toBe('montreal heights');
  });
});

describe('searchNeighborhoods', () => {
  it('lists everything when the query is empty or blank', () => {
    expect(slugs('')).toHaveLength(sample.length);
    expect(slugs('   ')).toHaveLength(sample.length);
    expect(searchNeighborhoods('').flatMap((s) => s.data)).toHaveLength(NEIGHBORHOODS.length);
  });

  it('matches by name, ignoring case', () => {
    expect(slugs('FREMONT')).toEqual(['fremont']);
    expect(slugs('park')).toEqual(['southpark']);
  });

  it('matches accents either way', () => {
    expect(slugs('montreal')).toEqual(['montreal-ave']);
    expect(slugs('Montréal')).toEqual(['montreal-ave']);
    expect(slugs('FRÉMONT')).toEqual(['fremont']);
  });

  it('matches by city as well as name', () => {
    expect(slugs('vashon')).toEqual(['vashon']);
    expect(slugs('seattle')).toEqual(['fremont', 'montreal-ave', 'southpark']);
  });

  it('drops regions with no matches', () => {
    const sections = searchNeighborhoods('redmond', sample);
    expect(sections.map((s) => s.title)).toEqual(['Eastside']);
    expect(searchNeighborhoods('zzz', sample)).toEqual([]);
  });

  it('keeps regions in the app’s order, not the list’s', () => {
    expect(searchNeighborhoods('', sample).map((s) => s.title)).toEqual([
      'North Seattle',
      'Central Seattle',
      'South Seattle',
      'Eastside',
      'Islands',
    ]);
    const all = searchNeighborhoods('').map((s) => s.title);
    expect(all).toEqual(REGIONS.filter((region) => all.includes(region)));
  });

  it('puts each neighborhood under its own region only', () => {
    for (const { title, data } of searchNeighborhoods('')) {
      expect(data.every((n) => n.region === title)).toBe(true);
    }
  });

  it('finds real neighborhoods from the shared list', () => {
    expect(searchNeighborhoods('ballard').flatMap((s) => s.data.map((n) => n.slug))).toContain(
      'ballard',
    );
  });
});

describe('neighborhoodLabel', () => {
  it('shows the city only when it differs from the name', () => {
    expect(neighborhoodLabel({ name: 'Vashon Island', city: 'Vashon' })).toBe(
      'Vashon Island · Vashon',
    );
    expect(neighborhoodLabel({ name: 'Redmond', city: 'Redmond' })).toBe('Redmond');
  });
});
