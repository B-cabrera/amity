import { describe, expect, it } from 'vitest';
import { agePhrase, placePhrase, podHeadline } from './headline.ts';
import type { Entrant, Pod } from './types.ts';

const names = {
  interests: new Map([
    ['hiking', 'Hiking'],
    ['coffee', 'Coffee'],
  ]),
  categories: new Map([['outdoors', 'Outdoors']]),
  traits: new Map([
    ['night-owl', 'night owls'],
    ['planner', 'planners'],
  ]),
  area: 'the Seattle area',
};

const member = (age: number, city: string) => ({ age, city }) as Entrant;

const pod = (overrides: Partial<Pod>): Pod => ({
  members: [member(27, 'Seattle'), member(28, 'Seattle'), member(29, 'Seattle')],
  pass: 'P5 (wildcard)',
  commonInterests: [],
  commonCategories: [],
  commonTraits: [],
  ...overrides,
});

describe('agePhrase', () => {
  it('names the third of the decade when everyone shares it', () => {
    expect(agePhrase([27, 28, 29])).toBe('your late 20s');
    expect(agePhrase([31, 32])).toBe('your early 30s');
  });
  it('falls back to the decade, then to a range', () => {
    expect(agePhrase([22, 28])).toBe('your 20s');
    expect(agePhrase([28, 32])).toBe('28–32');
  });
});

describe('placePhrase', () => {
  it('uses in / around / area depending on agreement', () => {
    const area = 'the Seattle area';
    expect(placePhrase(['Seattle', 'Seattle'], area)).toBe('in Seattle');
    expect(placePhrase(['Seattle', 'Seattle', 'Bellevue'], area)).toBe('around Seattle');
    expect(placePhrase(['Seattle', 'Bellevue', 'Kirkland'], area)).toBe('around the Seattle area');
  });
});

describe('podHeadline', () => {
  it('prefers shared interests, then category, then age and place', () => {
    expect(podHeadline(pod({ commonInterests: ['hiking', 'coffee'] }), names)).toBe(
      'You all like Hiking and Coffee!',
    );
    expect(podHeadline(pod({ commonCategories: ['outdoors'] }), names)).toBe(
      "You're all into Outdoors!",
    );
    expect(podHeadline(pod({ commonTraits: ['night-owl', 'planner'] }), names)).toBe(
      "You're all night owls and planners.",
    );
    expect(podHeadline(pod({}), names)).toBe("You're all in your late 20s, in Seattle.");
  });
  it('reads naturally with an age range', () => {
    const p = pod({
      members: [member(28, 'Seattle'), member(31, 'Bellevue'), member(32, 'Kirkland')],
    });
    expect(podHeadline(p, names)).toBe("You're all 28–32, around the Seattle area.");
  });
});
