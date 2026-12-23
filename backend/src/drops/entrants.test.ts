import { describe, expect, it } from 'vitest';
import {
  buildEntrants,
  dropDate,
  droppedByDissolvedPod,
  type DropInput,
  type PodMemberRow,
  type UserRow,
} from './entrants.ts';

// Thu Dec 24 2026, 7pm PST (already Friday in UTC)
const DROP_AT = new Date('2026-12-25T03:00:00Z');

const user = (id: string, overrides: Partial<UserRow> = {}): UserRow => ({
  id,
  birthdate: '1998-06-01',
  gender: 'woman',
  openToGenders: ['woman', 'man', 'nonbinary'],
  energy: 'in_between',
  neighborhood: 'ballard',
  profileCompletedAt: new Date('2026-12-01T00:00:00Z'),
  ...overrides,
});

const WEEK_AGO = new Date('2026-12-18T03:00:00Z');
const TWO_WEEKS_AGO = new Date('2026-12-11T03:00:00Z');

const membership = (
  podId: string,
  userId: string,
  overrides: Partial<PodMemberRow> = {},
): PodMemberRow => ({
  podId,
  userId,
  podStatus: 'closed',
  formedAt: WEEK_AGO,
  introPosted: true,
  left: false,
  ...overrides,
});

const input = (overrides: Partial<DropInput> = {}): DropInput => ({
  users: [],
  interests: [],
  traits: [],
  podMembers: [],
  lastEntries: [],
  ...overrides,
});

const byId = (entrants: ReturnType<typeof buildEntrants>) =>
  new Map(entrants.map((e) => [e.id, e]));

describe('dropDate', () => {
  it('is the Pacific calendar date, not the UTC one', () => {
    const date = dropDate(DROP_AT);
    expect([date.getFullYear(), date.getMonth() + 1, date.getDate()]).toEqual([2026, 12, 24]);
  });
});

describe('buildEntrants', () => {
  it('builds an entrant from the profile, picks and neighborhood', () => {
    const [entrant] = buildEntrants(
      input({
        users: [user('a', { gender: 'man', openToGenders: ['man'], energy: 'outgoing' })],
        interests: [
          { userId: 'a', slug: 'hiking', category: 'outdoors' },
          { userId: 'a', slug: 'climbing', category: 'outdoors' },
          { userId: 'a', slug: 'coffee', category: 'food-drink' },
        ],
        traits: [{ userId: 'a', slug: 'night-owl' }],
      }),
      DROP_AT,
    );

    expect(entrant).toMatchObject({
      id: 'a',
      age: 28,
      gender: 'man',
      energy: 'outgoing',
      city: 'Seattle',
      lat: 47.677,
      lng: -122.386,
      priority: 0,
    });
    expect([...entrant.openTo]).toEqual(['man']);
    expect([...entrant.interests]).toEqual(['hiking', 'climbing', 'coffee']);
    expect([...entrant.categories]).toEqual(['outdoors', 'food-drink']);
    expect([...entrant.traits]).toEqual(['night-owl']);
    expect(entrant.excluded.size).toBe(0);
  });

  it('uses the city of a neighborhood outside Seattle', () => {
    const [entrant] = buildEntrants(
      input({ users: [user('a', { neighborhood: 'bellevue' })] }),
      DROP_AT,
    );
    expect(entrant.city).toBe('Bellevue');
  });

  it('computes age on the drop date in Pacific time', () => {
    const entrants = byId(
      buildEntrants(
        input({
          users: [
            user('birthday-today', { birthdate: '1998-12-24' }),
            // already the 25th in UTC, but not yet in Seattle
            user('birthday-tomorrow', { birthdate: '1998-12-25' }),
          ],
        }),
        DROP_AT,
      ),
    );
    expect(entrants.get('birthday-today')!.age).toBe(28);
    expect(entrants.get('birthday-tomorrow')!.age).toBe(27);
  });

  it('skips users who are waitlisted, unfinished or missing profile fields', () => {
    const entrants = buildEntrants(
      input({
        users: [
          user('ready'),
          user('waitlisted', { neighborhood: null }),
          user('unknown-neighborhood', { neighborhood: 'atlantis' }),
          user('onboarding', { profileCompletedAt: null }),
          user('no-birthdate', { birthdate: null }),
          user('no-gender', { gender: null }),
          user('no-energy', { energy: null }),
        ],
      }),
      DROP_AT,
    );
    expect(entrants.map((e) => e.id)).toEqual(['ready']);
  });

  it('skips users in an active pod but not users whose pods have ended', () => {
    const entrants = buildEntrants(
      input({
        users: [user('in-pod'), user('pod-closed'), user('pod-dissolved'), user('new')],
        podMembers: [
          membership('p1', 'in-pod', { podStatus: 'active' }),
          membership('p2', 'pod-closed', { podStatus: 'closed' }),
          membership('p3', 'pod-dissolved', { podStatus: 'dissolved' }),
        ],
      }),
      DROP_AT,
    );
    expect(entrants.map((e) => e.id)).toEqual(['pod-closed', 'pod-dissolved', 'new']);
  });

  it('frees a member who left a pod that is still active, but keeps them apart from it', () => {
    const entrants = byId(
      buildEntrants(
        input({
          users: [user('left'), user('stayed')],
          podMembers: [
            membership('p1', 'left', { podStatus: 'active', left: true }),
            membership('p1', 'stayed', { podStatus: 'active' }),
          ],
        }),
        DROP_AT,
      ),
    );
    expect([...entrants.keys()]).toEqual(['left']);
    expect([...entrants.get('left')!.excluded]).toEqual(['stayed']);
  });

  it('excludes everyone a user has ever shared a pod with, both ways', () => {
    const entrants = byId(
      buildEntrants(
        input({
          users: [user('a'), user('b'), user('c'), user('d'), user('e')],
          podMembers: [
            membership('old1', 'a'),
            membership('old1', 'b', { left: true }),
            membership('old1', 'c'),
            membership('old2', 'a', { podStatus: 'dissolved' }),
            membership('old2', 'd', { podStatus: 'dissolved' }),
          ],
        }),
        DROP_AT,
      ),
    );
    expect([...entrants.get('a')!.excluded].sort()).toEqual(['b', 'c', 'd']);
    expect([...entrants.get('b')!.excluded].sort()).toEqual(['a', 'c']);
    expect([...entrants.get('c')!.excluded].sort()).toEqual(['a', 'b']);
    expect([...entrants.get('d')!.excluded]).toEqual(['a']);
    expect(entrants.get('e')!.excluded.size).toBe(0);
  });

  it('gives priority to users their last drop left unmatched', () => {
    const entrants = byId(
      buildEntrants(
        input({
          users: [user('unmatched'), user('matched'), user('new')],
          lastEntries: [
            { userId: 'unmatched', status: 'unmatched' },
            { userId: 'matched', status: 'matched' },
          ],
        }),
        DROP_AT,
      ),
    );
    expect(entrants.get('unmatched')!.priority).toBe(1);
    expect(entrants.get('matched')!.priority).toBe(0);
    expect(entrants.get('new')!.priority).toBe(0);
  });

  it('gives priority to users whose last pod dissolved after they posted an intro', () => {
    const entrants = byId(
      buildEntrants(
        input({
          users: [user('posted'), user('silent'), user('left'), user('closed'), user('older')],
          podMembers: [
            membership('p1', 'posted', { podStatus: 'dissolved' }),
            membership('p1', 'silent', { podStatus: 'dissolved', introPosted: false }),
            membership('p1', 'left', { podStatus: 'dissolved', left: true }),
            membership('p2', 'closed', { podStatus: 'closed' }),
            // dissolved two weeks ago, but a pod since then closed normally
            membership('p3', 'older', { podStatus: 'dissolved', formedAt: TWO_WEEKS_AGO }),
            membership('p4', 'older', { podStatus: 'closed' }),
          ],
        }),
        DROP_AT,
      ),
    );
    expect(Object.fromEntries([...entrants].map(([id, e]) => [id, e.priority]))).toEqual({
      posted: 1,
      silent: 0,
      left: 0,
      closed: 0,
      older: 0,
    });
  });

  it('always includes their own gender in openTo', () => {
    const [entrant] = buildEntrants(
      input({ users: [user('a', { gender: 'nonbinary', openToGenders: ['woman'] })] }),
      DROP_AT,
    );
    expect([...entrant.openTo].sort()).toEqual(['nonbinary', 'woman']);
  });
});

describe('droppedByDissolvedPod', () => {
  it("looks only at each user's most recent pod", () => {
    expect(
      droppedByDissolvedPod([
        membership('old', 'a', { podStatus: 'closed', formedAt: TWO_WEEKS_AGO }),
        membership('new', 'a', { podStatus: 'dissolved' }),
        membership('old', 'b', { podStatus: 'dissolved', formedAt: TWO_WEEKS_AGO }),
        membership('new', 'b', { podStatus: 'active' }),
      ]),
    ).toEqual(new Set(['a']));
  });
});
