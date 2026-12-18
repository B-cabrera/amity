import { describe, expect, it } from 'vitest';
import { findNeighborhood, NEIGHBORHOODS, REGIONS } from './neighborhoods.ts';

const SEATTLE = { lat: 47.6062, lng: -122.3321 };

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

describe('NEIGHBORHOODS', () => {
  it('has 65 entries with unique, URL-safe slugs that fit the users column', () => {
    expect(NEIGHBORHOODS).toHaveLength(65);
    const slugs = NEIGHBORHOODS.map((n) => n.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(slug.length).toBeLessThanOrEqual(40);
    }
  });

  it('has unique names', () => {
    const names = NEIGHBORHOODS.map((n) => n.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('puts every region to use, in list order', () => {
    const order = NEIGHBORHOODS.map((n) => REGIONS.indexOf(n.region));
    expect(new Set(order).size).toBe(REGIONS.length);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('keeps every entry within 60 km of downtown Seattle', () => {
    for (const n of NEIGHBORHOODS) expect(km(n, SEATTLE), n.name).toBeLessThan(60);
  });

  it('shows only Seattle as the city for Seattle neighborhoods', () => {
    const seattleRegions = new Set(REGIONS.slice(0, 4));
    const seattle = NEIGHBORHOODS.filter((n) => seattleRegions.has(n.region));
    expect(seattle).toHaveLength(27);
    expect(new Set(seattle.map((n) => n.city))).toEqual(new Set(['Seattle']));
    expect(NEIGHBORHOODS.filter((n) => n.city === 'Seattle')).toHaveLength(27);
  });
});

describe('findNeighborhood', () => {
  it('finds by slug', () => {
    expect(findNeighborhood('vashon-island')?.city).toBe('Vashon');
    expect(findNeighborhood('tacoma')).toBeUndefined();
  });
});
