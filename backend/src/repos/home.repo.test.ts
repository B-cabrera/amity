import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import type { User } from '@supabase/supabase-js';
import { getHome } from './home.repo.ts';
import * as avatar from '../util/avatar.ts';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';

const state = vi.hoisted(() => ({ rls: {} as object, admin: {} as object }));

vi.mock('../db/index.ts', () => ({
  get admin() {
    return state.admin;
  },
  dbAs: () => ({ rls: (work: (tx: object) => unknown) => work(state.rls) }),
}));
vi.mock('../util/avatar.ts');

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };
const NOW = new Date('2026-12-21T18:00:00Z'); // a Monday
// the computed drop: the Thursday after, 7pm in Los Angeles
const COMPUTED_DROP = '2026-12-25T03:00:00.000Z';

const membership = {
  id: 'pod-1',
  conversationId: 'conversation-1',
  headline: 'You all like hiking and coffee!',
  closesAt: new Date('2026-12-31T02:00:00Z'),
  introPrompt: 'What got you into hiking?',
  introDeadline: new Date('2026-12-27T03:00:00Z'),
  introPostedAt: new Date('2026-12-25T04:00:00Z'),
};
const sam = {
  id: 'user-123',
  firstName: 'Sam',
  bio: 'Trail runner',
  avatarPath: 'user-123/avatar/a.jpg',
  birthdate: '1998-12-21',
};
const alex = {
  id: 'user-456',
  firstName: 'Alex',
  bio: null,
  avatarPath: null,
  birthdate: '2000-12-22',
};

let rls: ReturnType<typeof fakeDb>;
let admin: ReturnType<typeof fakeDb>;
const useRls = (...results: unknown[][]) => {
  rls = fakeDb(results);
  state.rls = rls.db;
};
const useAdmin = (...results: unknown[][]) => {
  admin = fakeDb(results);
  state.admin = admin.db;
};

/** The caller's pod with Sam (the caller) and Alex in it, and the profile rows that go with it. */
const withPod = (upcoming: unknown[] = [], picks: unknown[] = []) => {
  useRls(
    [membership],
    upcoming,
    [
      { userId: 'user-123', introPostedAt: new Date('2026-12-25T04:00:00Z') },
      { userId: 'user-456', introPostedAt: null },
    ],
    [{ slug: 'coffee' }, { slug: 'hiking' }],
    picks,
  );
  useAdmin(
    [alex, sam],
    [
      { userId: 'user-123', slug: 'coffee' },
      { userId: 'user-456', slug: 'coffee' },
      { userId: 'user-123', slug: 'hiking' },
    ],
    [{ userId: 'user-456', slug: 'funny' }],
  );
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  useRls();
  useAdmin();
  vi.mocked(avatar.signAvatar).mockImplementation(async (_auth, path) => ({
    url: `https://signed/${path}`,
    cacheKey: path,
  }));
});

afterEach(() => vi.useRealTimers());

describe('getHome with an active pod', () => {
  it('returns the pod with everyone in it, the caller included', async () => {
    withPod();

    const home = await getHome(auth);

    expect(home.pod).toEqual({
      id: 'pod-1',
      conversationId: 'conversation-1',
      headline: 'You all like hiking and coffee!',
      commonInterests: ['coffee', 'hiking'],
      closesAt: '2026-12-31T02:00:00.000Z',
      introPrompt: 'What got you into hiking?',
      introDeadline: '2026-12-27T03:00:00.000Z',
      introPosted: true,
      picks: [],
      members: [
        {
          id: 'user-123',
          firstName: 'Sam',
          avatar: {
            url: 'https://signed/user-123/avatar/a.jpg',
            cacheKey: 'user-123/avatar/a.jpg',
          },
          age: 28,
          bio: 'Trail runner',
          interests: ['coffee', 'hiking'],
          traits: [],
          introPosted: true,
        },
        {
          id: 'user-456',
          firstName: 'Alex',
          avatar: null,
          age: 25,
          bio: null,
          interests: ['coffee'],
          traits: ['funny'],
          introPosted: false,
        },
      ],
    });
    expect(home.unmatchedLastDrop).toBe(false);
  });

  it('returns the caller’s picks in the order they were made', async () => {
    withPod([], [{ pickedId: 'user-456' }, { pickedId: 'user-789' }]);

    expect((await getHome(auth)).pod?.picks).toEqual(['user-456', 'user-789']);
  });

  it('has no picks before the caller picks anyone', async () => {
    withPod();

    expect((await getHome(auth)).pod?.picks).toEqual([]);
  });

  it('reads only the picks the caller made in this pod', async () => {
    withPod();

    await getHome(auth);

    expect(toSqlText(rls.argsOf(4, 'where')?.[0])).toBe(
      '("connection_picks"."pod_id" = $1 and "connection_picks"."picker_id" = $2)',
    );
  });

  it('is not given an ended pod, since the caller is in an active one', async () => {
    withPod();

    expect((await getHome(auth)).lastPod).toBeNull();
  });

  it('lists members in the pod’s order, not the order the profiles come back in', async () => {
    withPod();

    const home = await getHome(auth);

    expect(home.pod?.members.map((member) => member.id)).toEqual(['user-123', 'user-456']);
  });

  it('only reads the caller’s active pod that hasn’t closed yet, newest first', async () => {
    withPod();

    await getHome(auth);

    expect(toSqlText(rls.argsOf(0, 'where')?.[0])).toBe(
      '("pod_members"."user_id" = $1 and "pod_members"."left_at" is null and "pods"."status" = $2 and "pods"."closes_at" > $3)',
    );
    expect(toSqlText(rls.argsOf(0, 'orderBy')?.[0])).toBe('"pods"."created_at" desc');
  });

  it('never reads or returns gender, energy, neighborhood, phone or the birthdate', async () => {
    useRls([membership], [], [{ userId: 'user-123' }], []);
    // even a row that carries more than was asked for must not leak into the response
    useAdmin(
      [
        {
          ...sam,
          gender: 'woman',
          energy: 'high',
          neighborhood: 'ballard',
          phone: '+12065550123',
        },
      ],
      [],
      [],
    );

    const home = await getHome(auth);

    const [member] = home.pod!.members;
    expect(Object.keys(member!).sort()).toEqual(
      ['age', 'avatar', 'bio', 'firstName', 'id', 'interests', 'introPosted', 'traits'].sort(),
    );
    expect(JSON.stringify(home)).not.toMatch(/woman|high|ballard|2065550123|1998/);

    const [selected] = admin.argsOf(0, 'select') as [Record<string, unknown>];
    expect(Object.keys(selected).sort()).toEqual(
      ['avatarPath', 'bio', 'birthdate', 'firstName', 'id'].sort(),
    );
  });

  it('reads podmates’ fields only for the members of the caller’s pod', async () => {
    withPod();

    await getHome(auth);

    expect(toSqlText(admin.argsOf(0, 'where')?.[0])).toBe('"users"."id" in ($1, $2)');
    expect(toSqlText(admin.argsOf(1, 'where')?.[0])).toBe('"user_interests"."user_id" in ($1, $2)');
    expect(toSqlText(admin.argsOf(2, 'where')?.[0])).toBe('"user_traits"."user_id" in ($1, $2)');
    expect(rls.queries).toHaveLength(5);
    expect(admin.queries).toHaveLength(3);
  });

  it('leaves out a member photo that cannot be signed instead of failing the screen', async () => {
    withPod();
    vi.mocked(avatar.signAvatar).mockRejectedValue(new Error('Could not sign avatar URL: nope'));

    const home = await getHome(auth);

    expect(home.pod?.members.map((member) => member.avatar)).toEqual([null, null]);
    expect(home.pod?.members).toHaveLength(2);
  });

  it('leaves out a member whose profile is missing a name or birthdate', async () => {
    useRls([membership], [], [{ userId: 'user-123' }, { userId: 'user-456' }], []);
    useAdmin([sam, { ...alex, birthdate: null }], [], []);

    const home = await getHome(auth);

    expect(home.pod?.members.map((member) => member.id)).toEqual(['user-123']);
  });

  it('is not reported as unmatched, and does not look at drop entries', async () => {
    withPod();

    const home = await getHome(auth);

    expect(home.unmatchedLastDrop).toBe(false);
    // membership, next drop, members, common interests, picks: no drop entry or ended pod query
    expect(rls.queries).toHaveLength(5);
  });
});

describe('getHome without a pod', () => {
  it('returns no pod and reads no profiles', async () => {
    useRls([], [], []);

    const home = await getHome(auth);

    expect(home).toEqual({
      pod: null,
      nextDropAt: COMPUTED_DROP,
      unmatchedLastDrop: false,
      lastPod: null,
    });
    expect(admin.queries).toHaveLength(0);
  });

  it('is unmatched when the most recent drop entry was unmatched', async () => {
    useRls([], [], [{ status: 'unmatched' }]);

    expect((await getHome(auth)).unmatchedLastDrop).toBe(true);
  });

  it('is not unmatched when the most recent drop entry was matched', async () => {
    useRls([], [], [{ status: 'matched' }]);

    expect((await getHome(auth)).unmatchedLastDrop).toBe(false);
  });

  it('is not unmatched for someone who was never in a drop', async () => {
    useRls([], [], []);

    expect((await getHome(auth)).unmatchedLastDrop).toBe(false);
  });

  it('looks at the caller’s latest entry by when its drop was scheduled', async () => {
    useRls([], [], [{ status: 'unmatched' }]);

    await getHome(auth);

    expect(toSqlText(rls.argsOf(2, 'where')?.[0])).toBe('"drop_entries"."user_id" = $1');
    expect(toSqlText(rls.argsOf(2, 'orderBy')?.[0])).toBe('"drops"."scheduled_at" desc');
    expect(rls.argsOf(2, 'limit')).toEqual([1]);
  });
});

describe('getHome next drop', () => {
  it('is the earliest drop that has not run yet', async () => {
    useRls([], [{ scheduledAt: new Date('2026-12-24T03:00:00Z') }], []);

    expect((await getHome(auth)).nextDropAt).toBe('2026-12-24T03:00:00.000Z');

    expect(toSqlText(rls.argsOf(1, 'where')?.[0])).toBe(
      '("drops"."completed_at" is null and "drops"."scheduled_at" > $1)',
    );
    expect(toSqlText(rls.argsOf(1, 'orderBy')?.[0])).toBe('"drops"."scheduled_at" asc');
    expect(rls.argsOf(1, 'limit')).toEqual([1]);
  });

  it('is computed from the schedule when no drop is waiting', async () => {
    useRls([], [], []);

    expect((await getHome(auth)).nextDropAt).toBe(COMPUTED_DROP);
  });

  it('comes from the table for someone in a pod too', async () => {
    withPod([{ scheduledAt: new Date('2026-12-24T03:00:00Z') }]);

    expect((await getHome(auth)).nextDropAt).toBe('2026-12-24T03:00:00.000Z');
  });

  it('is computed for someone in a pod when no drop is waiting', async () => {
    withPod();

    expect((await getHome(auth)).nextDropAt).toBe(COMPUTED_DROP);
  });
});

describe('getHome lastPod', () => {
  const ended = {
    id: 'pod-0',
    status: 'closed' as const,
    dissolveReason: null,
    endedAt: new Date('2026-12-20T02:00:00Z'),
    revealedAt: new Date('2026-12-20T02:05:00Z'),
    introPostedAt: new Date('2026-12-15T04:00:00Z'),
  };
  // membership, next drop, last drop entry, ended pod, check-in
  const withEnded = (pod: object, checkin: unknown[] = []) => useRls([], [], [], [pod], checkin);

  it('is the caller’s pod that closed in the past week', async () => {
    withEnded(ended, [{ answer: 'planning' }]);

    expect((await getHome(auth)).lastPod).toEqual({
      id: 'pod-0',
      status: 'closed',
      dissolveReason: null,
      endedAt: '2026-12-20T02:00:00.000Z',
      revealed: true,
      canCheckIn: true,
      checkinAnswer: 'planning',
    });
  });

  it('is not revealed until the job has worked the reveal out', async () => {
    withEnded({ ...ended, revealedAt: null });

    expect((await getHome(auth)).lastPod).toMatchObject({ revealed: false, canCheckIn: true });
  });

  it('has no check-in answer until the caller gives one', async () => {
    withEnded(ended);

    expect((await getHome(auth)).lastPod?.checkinAnswer).toBeNull();
  });

  it('is a dissolved pod with its reason, and offers no check-in', async () => {
    withEnded({ ...ended, status: 'dissolved', dissolveReason: 'few_intros' });

    expect((await getHome(auth)).lastPod).toMatchObject({
      status: 'dissolved',
      dissolveReason: 'few_intros',
      canCheckIn: false,
    });
  });

  it('offers no check-in to someone who never posted their intro', async () => {
    withEnded({ ...ended, introPostedAt: null });

    expect((await getHome(auth)).lastPod).toMatchObject({ canCheckIn: false });
  });

  it('is the most recently ended pod the caller did not leave, from the last 7 days', async () => {
    withEnded(ended);

    await getHome(auth);

    expect(toSqlText(rls.argsOf(3, 'where')?.[0])).toBe(
      '("pod_members"."user_id" = $1 and "pod_members"."left_at" is null and "pods"."status" in ($2, $3) and "pods"."ended_at" >= $4)',
    );
    // exactly 7 days before now
    const { params } = new PgDialect({ casing: 'snake_case' }).sqlToQuery(
      rls.argsOf(3, 'where')?.[0] as SQL,
    );
    expect(params.at(-1)).toBe('2026-12-14T18:00:00.000Z');
    expect(toSqlText(rls.argsOf(3, 'orderBy')?.[0])).toBe('"pods"."ended_at" desc');
    expect(rls.argsOf(3, 'limit')).toEqual([1]);
  });

  it('reads the caller’s own check-in for that pod', async () => {
    withEnded(ended);

    await getHome(auth);

    expect(toSqlText(rls.argsOf(4, 'where')?.[0])).toBe(
      '("linkup_checkins"."pod_id" = $1 and "linkup_checkins"."user_id" = $2)',
    );
  });

  it('is null when no pod ended in the past week', async () => {
    useRls([], [], [], [], []);

    const home = await getHome(auth);

    expect(home.lastPod).toBeNull();
    // no check-in lookup without an ended pod
    expect(rls.queries).toHaveLength(4);
  });
});
