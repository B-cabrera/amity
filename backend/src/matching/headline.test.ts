import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
    assert.equal(agePhrase([27, 28, 29]), 'your late 20s');
    assert.equal(agePhrase([31, 32]), 'your early 30s');
  });
  it('falls back to the decade, then to a range', () => {
    assert.equal(agePhrase([22, 28]), 'your 20s');
    assert.equal(agePhrase([28, 32]), '28–32');
  });
});

describe('placePhrase', () => {
  it('uses in / around / city depending on agreement', () => {
    assert.equal(placePhrase(['Ballard', 'Ballard'], 'Seattle'), 'in Ballard');
    assert.equal(placePhrase(['Ballard', 'Ballard', 'Fremont'], 'Seattle'), 'around Ballard');
    assert.equal(placePhrase(['Ballard', 'Fremont', 'Queen Anne'], 'Seattle'), 'around Seattle');
  });
});

describe('podHeadline', () => {
  it('prefers shared interests, then category, then age and place', () => {
    assert.equal(
      podHeadline(pod({ commonInterests: ['hiking', 'coffee'] }), names),
      'You all like Hiking and Coffee!',
    );
    assert.equal(
      podHeadline(pod({ commonCategories: ['outdoors'] }), names),
      "You're all into Outdoors!",
    );
    assert.equal(
      podHeadline(pod({ commonTraits: ['night-owl', 'planner'] }), names),
      "You're all night owls and planners.",
    );
    assert.equal(podHeadline(pod({}), names), "You're all in your late 20s, in Ballard.");
  });
  it('reads naturally with an age range', () => {
    const p = pod({
      members: [member(28, 'Ballard'), member(31, 'Fremont'), member(32, 'Queen Anne')],
    });
    assert.equal(podHeadline(p, names), "You're all 28–32, around Seattle.");
  });
});
