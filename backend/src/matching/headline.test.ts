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
  city: 'Seattle',
};

const member = (age: number, neighborhood: string) => ({ age, neighborhood }) as Entrant;

const pod = (overrides: Partial<Pod>): Pod => ({
  members: [member(27, 'Ballard'), member(28, 'Ballard'), member(29, 'Ballard')],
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
  it('uses in / around / city depending on agreement', () => {
    expect(placePhrase(['Ballard', 'Ballard'], 'Seattle')).toBe('in Ballard');
    expect(placePhrase(['Ballard', 'Ballard', 'Fremont'], 'Seattle')).toBe('around Ballard');
    expect(placePhrase(['Ballard', 'Fremont', 'Queen Anne'], 'Seattle')).toBe('around Seattle');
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
    expect(podHeadline(pod({}), names)).toBe("You're all in your late 20s, in Ballard.");
  });
  it('reads naturally with an age range', () => {
    const p = pod({
      members: [member(28, 'Ballard'), member(31, 'Fremont'), member(32, 'Queen Anne')],
    });
    expect(podHeadline(p, names)).toBe("You're all 28–32, around Seattle.");
  });
});
