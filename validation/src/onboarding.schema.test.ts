import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ageOn,
  saveAboutSchema,
  saveInterestsSchema,
  saveLocationSchema,
  saveTraitsSchema,
} from './onboarding.schema.ts';

describe('ageOn', () => {
  const today = new Date(2026, 11, 17);

  it('counts a birthday today as a year older', () => {
    expect(ageOn('2008-12-17', today)).toBe(18);
  });

  it('waits for the birthday before counting the year', () => {
    expect(ageOn('2008-12-18', today)).toBe(17);
    expect(ageOn('2009-01-01', today)).toBe(17);
  });

  it('counts a birthday earlier in the year', () => {
    expect(ageOn('1990-03-04', today)).toBe(36);
  });
});

describe('saveAboutSchema', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17));
  });
  afterEach(() => vi.useRealTimers());

  const about = { firstName: 'Sam', birthdate: '1995-06-01', gender: 'woman' };

  it('accepts a full about step and trims the self-description', () => {
    expect(saveAboutSchema.parse({ ...about, genderSelfDescribed: '  genderfluid ' })).toEqual({
      ...about,
      genderSelfDescribed: 'genderfluid',
    });
  });

  it('accepts someone turning 18 today', () => {
    expect(saveAboutSchema.safeParse({ ...about, birthdate: '2008-12-17' }).success).toBe(true);
  });

  it.each([
    { birthdate: '2008-12-18' },
    { birthdate: '1900-01-01' },
    { birthdate: '1995-02-30' },
    { birthdate: '06/01/1995' },
    { birthdate: undefined },
    { gender: 'other' },
    { gender: undefined },
    { genderSelfDescribed: 'a'.repeat(41) },
    { firstName: '' },
  ])('rejects %o', (override) => {
    expect(saveAboutSchema.safeParse({ ...about, ...override }).success).toBe(false);
  });

  it('says why an under-18 birthdate is rejected', () => {
    const result = saveAboutSchema.safeParse({ ...about, birthdate: '2010-01-01' });
    expect(result.error?.issues[0].message).toBe('You must be 18 or older to use Amity.');
  });
});

describe('saveInterestsSchema', () => {
  const picks = (n: number) => Array.from({ length: n }, (_, i) => `interest-${i}`);

  it('accepts 3 to 10 picks', () => {
    expect(saveInterestsSchema.safeParse({ interests: picks(3) }).success).toBe(true);
    expect(saveInterestsSchema.safeParse({ interests: picks(10) }).success).toBe(true);
  });

  it.each([[picks(2)], [picks(11)], [['hiking', 'coffee', 'hiking']]])(
    'rejects %o',
    (interests) => {
      expect(saveInterestsSchema.safeParse({ interests }).success).toBe(false);
    },
  );
});

describe('saveTraitsSchema', () => {
  it('needs one energy and 1 to 3 style traits', () => {
    expect(saveTraitsSchema.safeParse({ energy: 'warm_up', traits: ['chill'] }).success).toBe(true);
    expect(saveTraitsSchema.safeParse({ energy: 'warm_up', traits: [] }).success).toBe(false);
    expect(
      saveTraitsSchema.safeParse({ energy: 'warm_up', traits: ['a', 'b', 'c', 'd'] }).success,
    ).toBe(false);
    expect(saveTraitsSchema.safeParse({ energy: 'loud', traits: ['chill'] }).success).toBe(false);
  });
});

describe('saveLocationSchema', () => {
  it('accepts a known neighborhood or a waitlist city', () => {
    expect(saveLocationSchema.parse({ kind: 'neighborhood', neighborhood: 'ballard' })).toEqual({
      kind: 'neighborhood',
      neighborhood: 'ballard',
    });
    expect(saveLocationSchema.parse({ kind: 'waitlist', city: '  Portland ' })).toEqual({
      kind: 'waitlist',
      city: 'Portland',
    });
  });

  it.each([
    { kind: 'neighborhood', neighborhood: 'tacoma' },
    { kind: 'waitlist', city: '   ' },
    { kind: 'waitlist', city: 'a'.repeat(61) },
    { kind: 'gps', lat: 47.6, lng: -122.3 },
  ])('rejects %o', (body) => {
    expect(saveLocationSchema.safeParse(body).success).toBe(false);
  });
});
