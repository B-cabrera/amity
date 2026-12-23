import type { HomeResponse, Pod, PodMember } from '@amity/validation';
import { ErrorCode } from '@amity/validation';
import { describe, expect, it } from 'vitest';
import {
  chatAccess,
  currentPicks,
  formatDeadline,
  formatTimeLeft,
  introCount,
  isIntroRequired,
  isPodEnded,
  nextIntroAttempt,
  pickCandidates,
  sameIds,
  togglePick,
  updatePod,
} from './pod';
import { ApiError } from '@/api/ApiError';

const NOW = new Date(2026, 11, 21, 12, 0).getTime();

const member = (id: string, introPosted: boolean): PodMember => ({
  id,
  firstName: id,
  avatar: null,
  age: 25,
  bio: null,
  interests: [],
  traits: [],
  introPosted,
});

const pod = (overrides: Partial<Pod> = {}): Pod => ({
  id: 'p1',
  conversationId: 'c1',
  headline: 'You all like hiking!',
  commonInterests: ['hiking'],
  closesAt: new Date(NOW + 5 * 24 * 3_600_000).toISOString(),
  introPrompt: 'What got you into hiking?',
  introDeadline: new Date(NOW + 48 * 3_600_000).toISOString(),
  introPosted: true,
  picks: [],
  members: [member('me', true), member('a', true), member('b', false)],
  ...overrides,
});

const home = (p: Pod | null): HomeResponse => ({
  pod: p,
  nextDropAt: new Date(NOW).toISOString(),
  unmatchedLastDrop: false,
  lastPod: null,
});

const access = (
  h: HomeResponse | undefined,
  extra: { introRequired?: boolean; ended?: boolean } = {},
) =>
  chatAccess({
    home: h,
    conversationId: 'c1',
    introRequired: extra.introRequired ?? false,
    endedLocally: extra.ended ?? false,
    now: NOW,
  }).state;

describe('chatAccess', () => {
  it('waits for the home query', () => {
    expect(access(undefined)).toBe('loading');
  });

  it('locks the chat until the caller posts an intro', () => {
    expect(access(home(pod({ introPosted: false })))).toBe('gate');
    expect(access(home(pod()), { introRequired: true })).toBe('gate');
    expect(access(home(pod()))).toBe('chat');
  });

  it('is read-only once the pod is not the active one', () => {
    expect(access(home(null))).toBe('ended');
    expect(access(home(pod({ conversationId: 'other' })))).toBe('ended');
    expect(access(home(pod({ closesAt: new Date(NOW).toISOString() })))).toBe('ended');
    expect(access(home(pod()), { ended: true })).toBe('ended');
    expect(access(home(null), { introRequired: true })).toBe('ended');
  });
});

describe('picks', () => {
  it('lists the others, pickable ones first', () => {
    const members = [member('b', false), member('me', true), member('a', true)];
    expect(pickCandidates(members, 'me').map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('drops picks of people who can no longer be picked', () => {
    expect(currentPicks(pod({ picks: ['a', 'gone', 'b'] }), 'me')).toEqual(['a']);
  });

  it('toggles up to the limit', () => {
    expect(togglePick([], 'a')).toEqual(['a']);
    expect(togglePick(['a', 'b'], 'a')).toEqual(['b']);
    expect(togglePick(['a', 'b'], 'c', 2)).toBeNull();
    expect(togglePick(['a', 'b'], 'b', 2)).toEqual(['a']);
  });

  it('compares picks ignoring order', () => {
    expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameIds(['a'], ['a', 'b'])).toBe(false);
  });
});

describe('updatePod', () => {
  it('only changes the matching pod', () => {
    const h = home(pod());
    expect(updatePod(h, 'p1', (p) => ({ ...p, picks: ['a'] }))?.pod?.picks).toEqual(['a']);
    expect(updatePod(h, 'p2', (p) => ({ ...p, picks: ['a'] }))).toBe(h);
    expect(updatePod(undefined, 'p1', (p) => p)).toBeUndefined();
  });
});

describe('introCount', () => {
  it('counts members who posted', () => {
    expect(introCount(pod().members)).toBe(2);
  });
});

describe('nextIntroAttempt', () => {
  let n = 0;
  const newId = () => `id${++n}`;

  it('keeps the clientId for a retry of the same text and makes a new one for new text', () => {
    const first = nextIntroAttempt(null, ' Hi all ', newId);
    expect(first).toEqual({ body: 'Hi all', clientId: 'id1' });
    expect(nextIntroAttempt(first, 'Hi all', newId)).toBe(first);
    expect(nextIntroAttempt(first, 'Hi everyone', newId)).toEqual({
      body: 'Hi everyone',
      clientId: 'id2',
    });
  });
});

describe('formatDeadline', () => {
  const now = new Date(2026, 11, 21, 12, 0); // a Monday

  it('names the day and the time', () => {
    expect(formatDeadline(new Date(2026, 11, 24, 19, 0).toISOString(), now)).toBe('Thursday 7 PM');
    expect(formatDeadline(new Date(2026, 11, 21, 19, 30).toISOString(), now)).toBe('today 7:30 PM');
    expect(formatDeadline(new Date(2026, 11, 22, 9, 5).toISOString(), now)).toBe(
      'tomorrow 9:05 AM',
    );
    expect(formatDeadline(new Date(2026, 11, 22, 0, 0).toISOString(), now)).toBe('tomorrow 12 AM');
  });
});

describe('formatTimeLeft', () => {
  const inMs = (ms: number) => new Date(NOW + ms).toISOString();

  it('counts down and stops at the deadline', () => {
    expect(formatTimeLeft(inMs((2 * 24 + 4) * 3_600_000 + 59_000), NOW)).toBe('2d 4h left');
    expect(formatTimeLeft(inMs(3 * 3_600_000 + 10 * 60_000), NOW)).toBe('3h 10m left');
    expect(formatTimeLeft(inMs(12 * 60_000), NOW)).toBe('12m left');
    expect(formatTimeLeft(inMs(30_000), NOW)).toBe('less than a minute left');
    expect(formatTimeLeft(inMs(0), NOW)).toBeNull();
  });
});

describe('error checks', () => {
  it('recognizes intro_required and a 409', () => {
    expect(isIntroRequired(new ApiError(403, 'Post your intro', [], ErrorCode.IntroRequired))).toBe(
      true,
    );
    expect(isIntroRequired(new ApiError(403, 'Nope'))).toBe(false);
    expect(isIntroRequired(new Error('x'))).toBe(false);
    expect(isPodEnded(new ApiError(409, 'Over'))).toBe(true);
    expect(isPodEnded(new ApiError(500, 'Oops'))).toBe(false);
  });
});
