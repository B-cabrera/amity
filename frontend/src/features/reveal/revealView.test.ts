import type { HomeResponse, Podmate, Reveal } from '@amity/validation';
import { describe, expect, it } from 'vitest';

import { ApiError } from '@/api/ApiError';
import {
  CHECKIN_OPTIONS,
  connectionTitle,
  groupTitle,
  hasConnections,
  homeWithCheckin,
  joinNames,
  noConnectionsCopy,
  revealQueryState,
  revealStep,
  withCheckinAnswer,
} from './revealView';

const person = (id: string, firstName: string): Podmate => ({
  id,
  firstName,
  avatar: null,
  age: 27,
  bio: null,
  interests: [],
  traits: [],
});

const reveal = (overrides: Partial<Reveal> = {}): Reveal => ({
  podId: 'pod-0',
  status: 'closed',
  dissolveReason: null,
  connections: [],
  groups: [],
  canCheckIn: true,
  checkinAnswer: null,
  ...overrides,
});

describe('joinNames', () => {
  it.each([
    [[], ''],
    [['Sam'], 'Sam'],
    [['Sam', 'Ana'], 'Sam and Ana'],
    [['You', 'Sam', 'Ana'], 'You, Sam and Ana'],
    [['A', 'B', 'C', 'D'], 'A, B, C and D'],
  ])('joins %j as "%s"', (names, text) => {
    expect(joinNames(names)).toBe(text);
  });
});

describe('connectionTitle', () => {
  it('names the person', () => {
    expect(connectionTitle(person('a', 'Ana'))).toBe('You and Ana connected!');
  });
});

describe('groupTitle', () => {
  const group = (members: Podmate[]) => ({ id: 'g1', conversationId: 'c1', members });

  it('puts the caller first and calls them You', () => {
    const members = [person('a', 'Sam'), person('me', 'Jo'), person('b', 'Ana')];
    expect(groupTitle(group(members), 'me')).toBe('You, Sam and Ana are a group');
  });

  it('handles a group of three', () => {
    expect(groupTitle(group([person('me', 'Jo'), person('a', 'Sam')]), 'me')).toBe(
      'You and Sam are a group',
    );
  });
});

describe('revealStep', () => {
  it('asks the check-in first when it can be answered and has not been', () => {
    expect(revealStep(reveal())).toBe('checkin');
  });

  it('goes straight to the reveal once answered', () => {
    expect(revealStep(reveal({ checkinAnswer: 'planning' }))).toBe('reveal');
  });

  it('skips the check-in when the member cannot check in', () => {
    expect(revealStep(reveal({ canCheckIn: false }))).toBe('reveal');
  });
});

describe('hasConnections', () => {
  it('is false with no connections and no groups', () => {
    expect(hasConnections(reveal())).toBe(false);
  });

  it('is true with either', () => {
    expect(
      hasConnections(reveal({ connections: [{ ...person('a', 'Ana'), conversationId: 'c1' }] })),
    ).toBe(true);
    expect(
      hasConnections(
        reveal({ groups: [{ id: 'g', conversationId: 'c1', members: [person('a', 'Ana')] }] }),
      ),
    ).toBe(true);
  });
});

describe('noConnectionsCopy', () => {
  it('names the weekday of the next drop', () => {
    const copy = noConnectionsCopy('2027-01-08T03:00:00.000Z');
    expect(copy.title).toBe('No connections this time.');
    expect(copy.body).toMatch(/^You're in for (Thursday|Friday)'s drop\.$/);
  });

  it('falls back to the next drop without a time', () => {
    expect(noConnectionsCopy(undefined).body).toBe("You're in for the next drop.");
  });
});

describe('CHECKIN_OPTIONS', () => {
  it('offers yes, planning to and no, in that order', () => {
    expect(CHECKIN_OPTIONS.map((option) => option.label)).toEqual(['Yes', 'Planning to', 'No']);
    expect(CHECKIN_OPTIONS.map((option) => option.answer)).toEqual(['yes', 'planning', 'no']);
  });
});

describe('withCheckinAnswer', () => {
  it('returns a copy with the answer', () => {
    const before = reveal();
    expect(withCheckinAnswer(before, 'yes').checkinAnswer).toBe('yes');
    expect(before.checkinAnswer).toBeNull();
  });
});

describe('homeWithCheckin', () => {
  const home = (lastPodId: string | null): HomeResponse => ({
    pod: null,
    nextDropAt: '2027-01-08T03:00:00.000Z',
    unmatchedLastDrop: false,
    lastPod: lastPodId
      ? {
          id: lastPodId,
          status: 'closed',
          dissolveReason: null,
          endedAt: '2027-01-07T02:00:00.000Z',
          revealed: true,
          canCheckIn: true,
          checkinAnswer: null,
        }
      : null,
  });

  it("fills in the ended pod's answer", () => {
    expect(homeWithCheckin(home('pod-0'), 'pod-0', 'no')?.lastPod?.checkinAnswer).toBe('no');
  });

  it('leaves home alone for another pod, no ended pod or nothing cached', () => {
    const other = home('pod-9');
    expect(homeWithCheckin(other, 'pod-0', 'no')).toBe(other);
    const none = home(null);
    expect(homeWithCheckin(none, 'pod-0', 'no')).toBe(none);
    expect(homeWithCheckin(undefined, 'pod-0', 'no')).toBeUndefined();
  });
});

describe('revealQueryState', () => {
  it('is ready with data, even if a refetch failed', () => {
    expect(revealQueryState({ data: reveal(), isError: true, error: new ApiError(500, 'x') })).toBe(
      'ready',
    );
  });

  it('is loading until it answers', () => {
    expect(revealQueryState({ data: undefined, isError: false, error: null })).toBe('loading');
  });

  it('calls a 404 unavailable and anything else an error to retry', () => {
    const failed = (error: unknown) => ({ data: undefined, isError: true, error });
    expect(revealQueryState(failed(new ApiError(404, 'nope')))).toBe('unavailable');
    expect(revealQueryState(failed(new ApiError(500, 'boom')))).toBe('error');
    expect(revealQueryState(failed(new ApiError(0, 'offline')))).toBe('error');
    expect(revealQueryState(failed(new Error('?')))).toBe('error');
  });
});
