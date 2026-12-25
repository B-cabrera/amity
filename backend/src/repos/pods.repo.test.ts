import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { getReveal, leavePod, postIntro, saveCheckin, savePicks } from './pods.repo.ts';
import { connectionPicks, linkupCheckins, messages } from '../db/schema.ts';
import * as avatar from '../util/avatar.ts';
import { fakeDb, toSqlParams, toSqlText } from '../../test/fakeDb.ts';
import { startChatPush } from '../push/chat.ts';

const state = vi.hoisted(() => ({ rls: {} as object, admin: {} as object, transactions: 0 }));

vi.mock('../db/index.ts', () => ({
  get admin() {
    // runs a transaction's work against the same recording fake
    return new Proxy(state.admin, {
      get: (target, prop) =>
        prop === 'transaction'
          ? (work: (tx: object) => unknown) => {
              state.transactions += 1;
              return work(target);
            }
          : Reflect.get(target, prop),
    });
  },
  dbAs: () => ({ rls: (work: (tx: object) => unknown) => work(state.rls) }),
}));
vi.mock('../util/avatar.ts');
vi.mock('../push/chat.ts');

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };
const NOW = new Date('2026-12-27T18:00:00Z');
const podId = '6f1c2d3e-0000-4000-8000-0000000000aa';
const conversationId = '6f1c2d3e-0000-4000-8000-000000000001';
const clientId = '0b9d5a3e-8f3c-4b5e-9a39-0f1f2f3f4f5f';

/** The caller's own row of an active pod they posted their intro in. */
const membership = (overrides: object = {}) => ({
  conversationId,
  status: 'active' as const,
  dissolveReason: null,
  closesAt: new Date('2026-12-31T02:00:00Z'),
  revealedAt: null,
  introPostedAt: new Date('2026-12-26T04:00:00Z'),
  leftAt: null,
  ...overrides,
});
const noIntro = { introPostedAt: null };

const introRow = (overrides: object = {}) => ({
  id: 31,
  conversationId,
  userId: 'user-123',
  kind: 'intro' as const,
  body: 'I got into hiking in college',
  clientId,
  createdAt: new Date('2026-12-27T18:00:00Z'),
  ...overrides,
});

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
const methodsOf = (index: number) => admin.queries[index]?.map((call) => call.method);
const failure = (work: Promise<unknown>) => work.catch((e: unknown) => e);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  state.transactions = 0;
  useRls();
  useAdmin();
  vi.mocked(avatar.signAvatar).mockImplementation(async (_auth, path) => ({
    url: `https://signed/${path}`,
    cacheKey: path,
  }));
});

afterEach(() => vi.useRealTimers());

describe('postIntro', () => {
  const request = { body: 'I got into hiking in college', clientId };

  it('saves an intro message from the caller and marks their intro posted, in one transaction', async () => {
    useRls([membership(noIntro)]);
    useAdmin([{ userId: 'user-123' }], [introRow()]);

    const result = await postIntro(auth, podId, request);

    expect(state.transactions).toBe(1);
    expect(methodsOf(0)).toEqual(['update', 'set', 'where', 'returning']);
    expect(admin.argsOf(0, 'set')).toEqual([{ introPostedAt: NOW }]);
    expect(admin.argsOf(1, 'values')).toEqual([
      { conversationId, userId: 'user-123', kind: 'intro', body: request.body, clientId },
    ]);
    expect(result).toEqual({
      created: true,
      message: {
        id: 31,
        conversationId,
        senderId: 'user-123',
        kind: 'intro',
        body: request.body,
        clientId,
        createdAt: '2026-12-27T18:00:00.000Z',
      },
    });
  });

  it('starts a chat push for the intro once its transaction is done', async () => {
    useRls([membership(noIntro)]);
    useAdmin([{ userId: 'user-123' }], [introRow()]);

    await postIntro(auth, podId, request);

    expect(startChatPush).toHaveBeenCalledExactlyOnceWith({
      conversationId,
      senderId: 'user-123',
      body: request.body,
    });
  });

  it('only claims the caller’s own row, while the intro is unposted, they have not left and the pod is still open (locked)', async () => {
    useRls([membership(noIntro)]);
    useAdmin([{ userId: 'user-123' }], [introRow()]);

    await postIntro(auth, podId, request);

    expect(toSqlText(admin.argsOf(0, 'where')?.[0])).toBe(
      `("pod_members"."pod_id" = $1 and "pod_members"."user_id" = $2 and "pod_members"."intro_posted_at" is null and "pod_members"."left_at" is null and exists (select 1 from "pods" where ("pods"."id" = $3 and "pods"."status" = $4 and "pods"."closes_at" > $5) for share))`,
    );
  });

  it('sends the close-time check to Postgres as an ISO timestamp, not Date.toString()', async () => {
    useRls([membership(noIntro)]);
    useAdmin([{ userId: 'user-123' }], [introRow()]);

    await postIntro(auth, podId, request);

    const closesAfter = toSqlParams(admin.argsOf(0, 'where')?.[0])[4];
    expect(closesAfter).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('proves membership as the caller before writing anything', async () => {
    useRls([membership(noIntro)]);
    useAdmin([{ userId: 'user-123' }], [introRow()]);

    await postIntro(auth, podId, request);

    expect(toSqlText(rls.argsOf(0, 'where')?.[0])).toBe(
      '("pod_members"."pod_id" = $1 and "pod_members"."user_id" = $2)',
    );
  });

  it('saves on conflict (user, clientId) do nothing, so a retry cannot duplicate', async () => {
    useRls([membership(noIntro)]);
    useAdmin([{ userId: 'user-123' }], [introRow()]);

    await postIntro(auth, podId, request);

    expect(admin.argsOf(1, 'onConflictDoNothing')).toEqual([
      { target: [messages.userId, messages.clientId] },
    ]);
  });

  it('returns the intro already saved when the same send is retried', async () => {
    useRls([membership()]);
    useAdmin([], [introRow()]);

    const result = await postIntro(auth, podId, request);

    expect(result.created).toBe(false);
    expect(result.message).toMatchObject({ id: 31, kind: 'intro', clientId });
    expect(startChatPush).not.toHaveBeenCalled();
    expect(toSqlText(admin.argsOf(1, 'where')?.[0])).toBe(
      '("messages"."user_id" = $1 and "messages"."client_id" = $2)',
    );
  });

  it('answers 409 when the caller already posted a different intro', async () => {
    useRls([membership()]);
    useAdmin([], []);

    const error = await failure(postIntro(auth, podId, request));

    expect(error).toMatchObject({ status: 409, message: 'You already posted your intro.' });
    expect(admin.queries).toHaveLength(2);
  });

  it('answers 409 when the retried clientId belongs to a chat message, not the intro', async () => {
    useRls([membership()]);
    useAdmin([], [introRow({ kind: 'user' })]);

    expect(await failure(postIntro(auth, podId, request))).toMatchObject({ status: 409 });
  });

  it('answers 409 when the retried clientId belongs to a message in another conversation', async () => {
    useRls([membership()]);
    useAdmin([], [introRow({ conversationId: 'another-conversation' })]);

    expect(await failure(postIntro(auth, podId, request))).toMatchObject({ status: 409 });
  });

  it('answers 409 when the clientId already belongs to another message, which undoes the claim', async () => {
    useRls([membership(noIntro)]);
    useAdmin([{ userId: 'user-123' }], []);

    const error = await failure(postIntro(auth, podId, request));

    expect(error).toMatchObject({ status: 409 });
    // thrown inside the transaction, so the already-posted mark is rolled back with it
    expect(state.transactions).toBe(1);
  });

  it.each([
    ['is not a member of the pod (or it does not exist)', []],
    ['left the pod', [membership({ ...noIntro, leftAt: new Date('2026-12-27T01:00:00Z') })]],
  ])('answers 404 and writes nothing when the caller %s', async (_name, rows) => {
    useRls(rows);

    const error = await failure(postIntro(auth, podId, request));

    expect(error).toMatchObject({ status: 404, message: 'Pod not found.' });
    expect(admin.queries).toHaveLength(0);
  });

  it.each([
    ['closed', { status: 'closed' }],
    ['dissolved', { status: 'dissolved' }],
    ['past its close time', { closesAt: new Date('2026-12-27T17:59:59Z') }],
  ])('answers 409 and writes nothing when the pod is %s', async (_name, overrides) => {
    useRls([membership({ ...noIntro, ...overrides })]);

    const error = await failure(postIntro(auth, podId, request));

    expect(error).toMatchObject({ status: 409, message: 'This pod has ended.' });
    expect(admin.queries).toHaveLength(0);
  });
});

describe('leavePod', () => {
  it('marks the caller as left and drops their picks and the picks of them, in one transaction', async () => {
    useRls([membership()]);
    useAdmin([{ userId: 'user-123' }]);

    await leavePod(auth, podId);

    expect(state.transactions).toBe(1);
    expect(methodsOf(0)).toEqual(['update', 'set', 'where', 'returning']);
    expect(admin.argsOf(0, 'set')).toEqual([{ leftAt: NOW }]);
    expect(toSqlText(admin.argsOf(0, 'where')?.[0])).toBe(
      `("pod_members"."pod_id" = $1 and "pod_members"."user_id" = $2 and "pod_members"."left_at" is null and exists (select 1 from "pods" where ("pods"."id" = $3 and "pods"."status" = $4 and "pods"."closes_at" > $5) for share))`,
    );
    expect(methodsOf(1)).toEqual(['delete', 'where']);
    expect(admin.queries[1]![0]!.args).toEqual([connectionPicks]);
    expect(toSqlText(admin.argsOf(1, 'where')?.[0])).toBe(
      '("connection_picks"."pod_id" = $1 and ("connection_picks"."picker_id" = $2 or "connection_picks"."picked_id" = $3))',
    );
  });

  it('is quiet: no message is saved and the pod is left active', async () => {
    useRls([membership()]);
    useAdmin([{ userId: 'user-123' }]);

    await leavePod(auth, podId);

    // only the member row is updated and picks deleted; no insert, and `pods` is only read (locked)
    expect(admin.queries.map((query) => query[0]!.method)).toEqual(['update', 'delete']);
    expect(JSON.stringify(admin.argsOf(0, 'set'))).not.toMatch(/status|dissolve/);
  });

  it('drops no picks when the pod ended (or they left) between the check and the write', async () => {
    useRls([membership()]);
    useAdmin([]);

    await expect(leavePod(auth, podId)).resolves.toBeUndefined();

    expect(admin.queries.map((query) => query[0]!.method)).toEqual(['update']);
  });

  it('is fine to do twice, and then changes nothing', async () => {
    useRls([membership({ leftAt: new Date('2026-12-27T01:00:00Z') })]);

    await expect(leavePod(auth, podId)).resolves.toBeUndefined();

    expect(admin.queries).toHaveLength(0);
  });

  it('answers 404 when the caller is not in the pod', async () => {
    useRls([]);

    const error = await failure(leavePod(auth, podId));

    expect(error).toMatchObject({ status: 404, message: 'Pod not found.' });
    expect(admin.queries).toHaveLength(0);
  });

  it.each([
    ['closed', { status: 'closed' }],
    ['dissolved', { status: 'dissolved' }],
    ['past its close time', { closesAt: new Date('2026-12-27T17:59:59Z') }],
  ])('answers 409 and changes nothing when the pod is %s', async (_name, overrides) => {
    useRls([membership(overrides)]);

    const error = await failure(leavePod(auth, podId));

    expect(error).toMatchObject({ status: 409, message: 'This pod has ended.' });
    expect(admin.queries).toHaveLength(0);
  });
});

describe('savePicks', () => {
  const alex = 'user-456';
  const jo = 'user-789';

  it('replaces the caller’s picks in one transaction and returns them', async () => {
    useRls([membership()]);
    useAdmin([{ userId: alex }, { userId: jo }], [], []);

    const result = await savePicks(auth, podId, { userIds: [alex, jo] });

    expect(result).toEqual({ userIds: [alex, jo] });
    expect(state.transactions).toBe(1);
    expect(admin.queries[1]![0]!.args).toEqual([connectionPicks]);
    expect(toSqlText(admin.argsOf(1, 'where')?.[0])).toBe(
      '("connection_picks"."pod_id" = $1 and "connection_picks"."picker_id" = $2)',
    );
    expect(admin.argsOf(2, 'values')).toEqual([
      [
        { podId, pickerId: 'user-123', pickedId: alex },
        { podId, pickerId: 'user-123', pickedId: jo },
      ],
    ]);
  });

  it('checks that every pick is a current member who posted an intro in a still-open pod, and locks those rows', async () => {
    useRls([membership()]);
    useAdmin([{ userId: alex }], [], []);

    await savePicks(auth, podId, { userIds: [alex] });

    expect(toSqlText(admin.argsOf(0, 'where')?.[0])).toBe(
      `("pod_members"."pod_id" = $1 and "pod_members"."user_id" in ($2) and "pod_members"."left_at" is null and "pod_members"."intro_posted_at" is not null and exists (select 1 from "pods" where ("pods"."id" = $3 and "pods"."status" = $4 and "pods"."closes_at" > $5) for share))`,
    );
    expect(admin.argsOf(0, 'for')).toEqual(['share']);
  });

  it('clears the caller’s picks when the list is empty, without looking anyone up', async () => {
    useRls([membership()]);
    useAdmin([]);

    const result = await savePicks(auth, podId, { userIds: [] });

    expect(result).toEqual({ userIds: [] });
    expect(admin.queries.map((query) => query[0]!.method)).toEqual(['delete']);
  });

  it('answers 400 and saves nothing when a pick left, has no intro or is not in the pod', async () => {
    useRls([membership()]);
    useAdmin([{ userId: alex }]);

    const error = await failure(savePicks(auth, podId, { userIds: [alex, jo] }));

    expect(error).toMatchObject({
      status: 400,
      message: 'You can only pick other people in your pod who posted an intro.',
    });
    // only the check ran: the old picks are still there
    expect(admin.queries).toHaveLength(1);
  });

  it('answers 400 when the caller picks themselves', async () => {
    useRls([membership()]);
    useAdmin([{ userId: 'user-123' }]);

    const error = await failure(savePicks(auth, podId, { userIds: ['user-123'] }));

    expect(error).toMatchObject({ status: 400 });
    expect(admin.queries).toHaveLength(1);
  });

  it('answers 403 intro_required before the caller posts their intro', async () => {
    useRls([membership(noIntro)]);

    const error = await failure(savePicks(auth, podId, { userIds: [alex] }));

    expect(error).toMatchObject({ status: 403, code: 'intro_required' });
    expect(admin.queries).toHaveLength(0);
  });

  it.each([
    ['is not a member', []],
    ['left the pod', [membership({ leftAt: new Date('2026-12-27T01:00:00Z') })]],
  ])('answers 404 when the caller %s', async (_name, rows) => {
    useRls(rows);

    expect(await failure(savePicks(auth, podId, { userIds: [alex] }))).toMatchObject({
      status: 404,
    });
    expect(admin.queries).toHaveLength(0);
  });

  it.each([
    ['closed', { status: 'closed' }],
    ['dissolved', { status: 'dissolved' }],
    ['past its close time', { closesAt: new Date('2026-12-27T17:59:59Z') }],
  ])('answers 409 and keeps the old picks when the pod is %s', async (_name, overrides) => {
    useRls([membership(overrides)]);

    const error = await failure(savePicks(auth, podId, { userIds: [alex] }));

    expect(error).toMatchObject({ status: 409, message: 'This pod has ended.' });
    expect(admin.queries).toHaveLength(0);
  });
});

describe('getReveal', () => {
  const revealedPod = (overrides: object = {}) =>
    membership({
      status: 'closed',
      revealedAt: new Date('2026-12-31T02:05:00Z'),
      closesAt: new Date('2026-12-27T02:00:00Z'),
      ...overrides,
    });
  type Profile = {
    id: string;
    firstName: string;
    bio: string | null;
    avatarPath: null;
    birthdate: string;
  };
  const sam: Profile = {
    id: 'user-123',
    firstName: 'Sam',
    bio: null,
    avatarPath: null,
    birthdate: '1998-12-21',
  };
  const alex = {
    id: 'user-456',
    firstName: 'Alex',
    bio: 'Climber',
    avatarPath: null,
    birthdate: '2000-12-28',
  };
  const jo = {
    id: 'user-789',
    firstName: 'Jo',
    bio: null,
    avatarPath: null,
    birthdate: '1999-01-01',
  };
  const podmate = (profile: Profile, age: number, interests: string[] = []) => ({
    id: profile.id,
    firstName: profile.firstName,
    avatar: null,
    age,
    bio: profile.bio,
    interests,
    traits: [],
  });

  /** A reveal where Sam connected with Alex (user_a is whoever sorts first) and is in a group with both. */
  const withConnections = (pod = revealedPod(), checkin: unknown[] = []) => {
    useRls(
      [pod],
      [{ userAId: 'user-123', userBId: 'user-456', conversationId: 'direct-1' }],
      ['user-123', 'user-456', 'user-789'].map((userId) => ({
        groupId: 'group-1',
        conversationId: 'group-chat-1',
        userId,
      })),
      checkin,
    );
    useAdmin([alex, jo, sam], [{ userId: 'user-456', slug: 'hiking' }], []);
  };

  it('returns the people the caller connected with and their groups', async () => {
    withConnections();

    const reveal = await getReveal(auth, podId);

    expect(reveal).toEqual({
      podId,
      status: 'closed',
      dissolveReason: null,
      connections: [{ ...podmate(alex, 25, ['hiking']), conversationId: 'direct-1' }],
      groups: [
        {
          id: 'group-1',
          conversationId: 'group-chat-1',
          members: [podmate(sam, 28), podmate(alex, 25, ['hiking']), podmate(jo, 27)],
        },
      ],
      canCheckIn: true,
      checkinAnswer: null,
    });
  });

  it('returns the other person of each connection, whichever side of the pair the caller is', async () => {
    useRls(
      [revealedPod()],
      [
        { userAId: 'user-123', userBId: 'user-456' },
        { userAId: 'user-001', userBId: 'user-123' },
      ],
      [],
      [],
    );
    useAdmin([alex, { ...jo, id: 'user-001', firstName: 'Kai' }], [], []);

    const reveal = await getReveal(auth, podId);

    expect(reveal.connections.map((person) => person.firstName)).toEqual(['Alex', 'Kai']);
    expect(toSqlText(admin.argsOf(0, 'where')?.[0])).toBe('"users"."id" in ($1, $2)');
  });

  it('reads only this pod’s live connections that include the caller, as the caller', async () => {
    withConnections();

    await getReveal(auth, podId);

    expect(toSqlText(rls.argsOf(1, 'where')?.[0])).toBe(
      '("connections"."pod_id" = $1 and "connections"."disconnected_at" is null and ("connections"."user_a_id" = $2 or "connections"."user_b_id" = $3))',
    );
    expect(toSqlText(rls.argsOf(2, 'where')?.[0])).toBe('"connection_groups"."pod_id" = $1');
    expect(toSqlText(rls.argsOf(3, 'where')?.[0])).toBe(
      '("linkup_checkins"."pod_id" = $1 and "linkup_checkins"."user_id" = $2)',
    );
    expect(admin.queries).toHaveLength(3);
  });

  it('reads public profiles only for people in the caller’s connections and groups', async () => {
    withConnections();

    await getReveal(auth, podId);

    expect(toSqlText(admin.argsOf(0, 'where')?.[0])).toBe('"users"."id" in ($1, $2, $3)');
  });

  it('includes the caller’s check-in answer', async () => {
    withConnections(revealedPod(), [{ answer: 'planning' }]);

    expect((await getReveal(auth, podId)).checkinAnswer).toBe('planning');
  });

  it('says "no connections" with empty lists, and reads no profiles', async () => {
    useRls([revealedPod()], [], [], []);

    const reveal = await getReveal(auth, podId);

    expect(reveal.connections).toEqual([]);
    expect(reveal.groups).toEqual([]);
    expect(admin.queries).toHaveLength(0);
  });

  it('reveals a dissolved pod with its reason, but offers no check-in', async () => {
    useRls([revealedPod({ status: 'dissolved', dissolveReason: 'few_intros' })], [], [], []);

    const reveal = await getReveal(auth, podId);

    expect(reveal).toMatchObject({
      status: 'dissolved',
      dissolveReason: 'few_intros',
      canCheckIn: false,
    });
  });

  it('leaves out a connection whose profile is unfinished', async () => {
    useRls([revealedPod()], [{ userAId: 'user-123', userBId: 'user-456' }], [], []);
    useAdmin([{ ...alex, birthdate: null }], [], []);

    expect((await getReveal(auth, podId)).connections).toEqual([]);
  });

  it.each([
    ['is not in the pod', []],
    ['has not been revealed yet', [revealedPod({ revealedAt: null })]],
    ['is still active', [revealedPod({ status: 'active' })]],
    ['was left by the caller', [revealedPod({ leftAt: new Date('2026-12-27T01:00:00Z') })]],
    ['was never joined by an intro from the caller', [revealedPod({ introPostedAt: null })]],
  ])('answers 404 when the pod %s', async (_name, rows) => {
    useRls(rows);

    const error = await failure(getReveal(auth, podId));

    expect(error).toMatchObject({ status: 404, message: 'Pod not found.' });
    expect(rls.queries).toHaveLength(1);
    expect(admin.queries).toHaveLength(0);
  });
});

describe('saveCheckin', () => {
  const closedPod = (overrides: object = {}) => membership({ status: 'closed', ...overrides });

  it('saves the caller’s answer, updating it if they answered before', async () => {
    useRls([closedPod()]);

    const result = await saveCheckin(auth, podId, { answer: 'yes' });

    expect(result).toEqual({ answer: 'yes' });
    expect(admin.queries[0]![0]!.args).toEqual([linkupCheckins]);
    expect(admin.argsOf(0, 'values')).toEqual([{ podId, userId: 'user-123', answer: 'yes' }]);
    expect(admin.argsOf(0, 'onConflictDoUpdate')).toEqual([
      {
        target: [linkupCheckins.podId, linkupCheckins.userId],
        set: { answer: 'yes', updatedAt: NOW },
      },
    ]);
  });

  it.each([
    ['is not in the pod', []],
    ['left the pod', [closedPod({ leftAt: new Date('2026-12-27T01:00:00Z') })]],
    ['never posted an intro', [closedPod({ introPostedAt: null })]],
    ['is still running', [membership()]],
  ])('answers 404 and saves nothing when the caller %s', async (_name, rows) => {
    useRls(rows);

    const error = await failure(saveCheckin(auth, podId, { answer: 'no' }));

    expect(error).toMatchObject({ status: 404, message: 'Pod not found.' });
    expect(admin.queries).toHaveLength(0);
  });

  it('answers 409 and saves nothing when the pod dissolved early', async () => {
    useRls([membership({ status: 'dissolved', dissolveReason: 'few_intros' })]);

    const error = await failure(saveCheckin(auth, podId, { answer: 'no' }));

    expect(error).toMatchObject({ status: 409 });
    expect(admin.queries).toHaveLength(0);
  });
});
