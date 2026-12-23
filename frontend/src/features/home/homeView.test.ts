import type { HomeResponse, Pod, PodMember, ProfileResponse } from '@amity/validation';
import { describe, expect, it } from 'vitest';
import { initial, interestNames, podFaces, selectHomeView } from './homeView';

const podmate = (id: string, firstName: string): PodMember => ({
  id,
  firstName,
  avatar: null,
  age: 27,
  bio: null,
  interests: [],
  traits: [],
  introPosted: true,
});

const pod: Pod = {
  id: 'pod-1',
  conversationId: 'convo-1',
  headline: 'You all like hiking and coffee!',
  commonInterests: ['hiking', 'coffee'],
  closesAt: '2027-01-14T02:00:00.000Z',
  introPrompt: 'What got you into hiking?',
  introDeadline: '2027-01-10T03:00:00.000Z',
  introPosted: true,
  picks: [],
  members: [podmate('me', 'Sam'), podmate('a', 'Ana'), podmate('b', 'Ben')],
};

const profile = (location: ProfileResponse['location']) =>
  ({ id: 'me', firstName: 'Sam', location }) as ProfileResponse;

const home = (overrides: Partial<HomeResponse> = {}): HomeResponse => ({
  pod: null,
  nextDropAt: '2027-01-08T03:00:00.000Z',
  unmatchedLastDrop: false,
  lastPod: null,
  ...overrides,
});

const neighborhood = profile({ kind: 'neighborhood', neighborhood: 'mission' });
const loaded = <T>(data: T) => ({ data, isError: false });
const pending = { data: undefined, isError: false };
const failed = { data: undefined, isError: true };

describe('selectHomeView', () => {
  it('shows the pod when there is one', () => {
    expect(selectHomeView(loaded(neighborhood), loaded(home({ pod })))).toEqual({
      kind: 'pod',
      pod,
      nextDropAt: '2027-01-08T03:00:00.000Z',
    });
  });

  it('shows the pod even if the last drop missed them', () => {
    expect(
      selectHomeView(loaded(neighborhood), loaded(home({ pod, unmatchedLastDrop: true }))),
    ).toMatchObject({
      kind: 'pod',
    });
  });

  it('says so when the last drop missed them and there is no pod', () => {
    expect(selectHomeView(loaded(neighborhood), loaded(home({ unmatchedLastDrop: true })))).toEqual(
      { kind: 'unmatched', nextDropAt: '2027-01-08T03:00:00.000Z' },
    );
  });

  it('counts down to the next drop otherwise', () => {
    expect(selectHomeView(loaded(neighborhood), loaded(home()))).toEqual({
      kind: 'waiting',
      nextDropAt: '2027-01-08T03:00:00.000Z',
    });
  });

  it('shows the waitlist message without waiting on the home query', () => {
    const waitlisted = profile({ kind: 'waitlist', city: 'Portland' });
    const expected = { kind: 'waitlist', city: 'Portland' };

    expect(selectHomeView(loaded(waitlisted), pending)).toEqual(expected);
    expect(selectHomeView(loaded(waitlisted), failed)).toEqual(expected);
    expect(selectHomeView(loaded(waitlisted), loaded(home({ pod })))).toEqual(expected);
  });

  it('loads until both queries have data', () => {
    expect(selectHomeView(pending, pending)).toEqual({ kind: 'loading' });
    expect(selectHomeView(loaded(neighborhood), pending)).toEqual({ kind: 'loading' });
    expect(selectHomeView(pending, loaded(home()))).toEqual({ kind: 'loading' });
  });

  it('errors when a query failed and there is nothing to show', () => {
    expect(selectHomeView(loaded(neighborhood), failed)).toEqual({ kind: 'error' });
    expect(selectHomeView(failed, loaded(home()))).toEqual({ kind: 'error' });
  });

  it('keeps showing data when a refetch fails', () => {
    expect(
      selectHomeView(loaded(neighborhood), { data: home({ pod }), isError: true }),
    ).toMatchObject({ kind: 'pod' });
  });
});

describe('podFaces', () => {
  it('puts the caller last and calls them You', () => {
    const faces = podFaces(pod.members, 'me');

    expect(faces.map((face) => face.label)).toEqual(['Ana', 'Ben', 'You']);
    expect(faces.map((face) => face.isYou)).toEqual([false, false, true]);
  });

  it('labels everyone by first name when the caller is not a member', () => {
    expect(podFaces(pod.members, 'someone-else').map((face) => face.label)).toEqual([
      'Sam',
      'Ana',
      'Ben',
    ]);
  });
});

describe('initial', () => {
  it.each([
    ['ana', 'A'],
    ['  Ben', 'B'],
    ['', ''],
  ])('takes the first letter of "%s"', (name, expected) => {
    expect(initial(name)).toBe(expected);
  });
});

describe('interestNames', () => {
  const catalog = {
    categories: [
      { interests: [{ slug: 'hiking', name: 'Hiking' }] },
      { interests: [{ slug: 'board-games', name: 'Board games' }] },
    ],
  };

  it('uses catalog names', () => {
    expect(interestNames(['board-games', 'hiking'], catalog)).toEqual(['Board games', 'Hiking']);
  });

  it('falls back to a readable slug before the catalog loads or for an unknown slug', () => {
    expect(interestNames(['trivia-night', 'hiking'], undefined)).toEqual([
      'Trivia night',
      'Hiking',
    ]);
    expect(interestNames(['trivia-night'], catalog)).toEqual(['Trivia night']);
  });
});
