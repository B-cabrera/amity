import { describe, expect, it } from 'vitest';
import { fakeDb, toSqlParams, toSqlText } from '../../test/fakeDb.ts';
import type { Db } from './end.ts';
import { endDuePods, endedMessage, endPod, findEndingPods } from './end.ts';
import type { Push } from '../push/send.ts';

const FORMED = new Date('2026-12-25T03:00:00Z');
const DEADLINE = new Date('2026-12-27T03:00:00Z');
const CLOSES = new Date('2027-01-01T02:00:00Z');
const AFTER_DEADLINE = new Date('2026-12-27T03:05:00Z');
const POSTED = new Date('2026-12-25T04:00:00Z');

const podRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'pod-1',
  status: 'active',
  introDeadline: DEADLINE,
  closesAt: CLOSES,
  conversationId: 'conv-1',
  ...overrides,
});

const member = (userId: string, introPosted = true, left = false) => ({
  userId,
  introPostedAt: introPosted ? POSTED : null,
  leftAt: left ? FORMED : null,
});

const mutual = (a: string, b: string) => [
  { pickerId: a, pickedId: b },
  { pickerId: b, pickedId: a },
];

const methodsOf = (queries: { method: string }[][]) => queries.map((q) => q[0].method);

const counter = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe('endedMessage', () => {
  it('says why the pod ended and points to the reveal', () => {
    expect(endedMessage({ status: 'closed' })).toBe(
      'This pod has closed. Check Home for your reveal.',
    );
    expect(endedMessage({ status: 'dissolved', reason: 'few_intros' })).toMatch(/intro/);
    expect(endedMessage({ status: 'dissolved', reason: 'too_few_members' })).toMatch(/members/);
  });
});

describe('findEndingPods', () => {
  it('stops after one query when no pod is active', async () => {
    const { db, queries } = fakeDb([[]]);
    expect(await findEndingPods(db as Db, AFTER_DEADLINE)).toEqual([]);
    expect(queries).toHaveLength(1);
  });

  it('returns the active pods due to end, in id order', async () => {
    const { db, queries, argsOf } = fakeDb([
      [
        { id: 'pod-a', introDeadline: DEADLINE, closesAt: CLOSES },
        { id: 'pod-b', introDeadline: DEADLINE, closesAt: CLOSES },
        { id: 'pod-c', introDeadline: DEADLINE, closesAt: CLOSES },
      ],
      [
        // pod-a: healthy
        ...['a1', 'a2', 'a3'].map((u) => ({ podId: 'pod-a', ...member(u) })),
        // pod-b: one intro by the deadline
        { podId: 'pod-b', ...member('b1') },
        { podId: 'pod-b', ...member('b2', false) },
        { podId: 'pod-b', ...member('b3', false) },
        // pod-c: no members loaded at all
      ],
    ]);

    expect(await findEndingPods(db as Db, AFTER_DEADLINE)).toEqual(['pod-b', 'pod-c']);
    expect(toSqlText(argsOf(0, 'where')![0])).toBe('"pods"."status" = $1');
    expect(argsOf(0, 'orderBy')).toBeDefined();
    expect(toSqlText(argsOf(1, 'where')![0])).toBe('"pod_members"."pod_id" in ($1, $2, $3)');
    expect(queries).toHaveLength(2);
  });
});

describe('endPod', () => {
  it('dissolves for few intros: no reveal rows when nobody is mutual', async () => {
    const { db, queries, argsOf } = fakeDb([
      [podRow()],
      [member('a'), member('b', false), member('c', false)],
      [{ pickerId: 'a', pickedId: 'b' }],
      [{ id: 'pod-1' }],
      [],
    ]);

    const outcome = await endPod(db as Db, 'pod-1', AFTER_DEADLINE, AFTER_DEADLINE);

    expect(outcome).toEqual({
      podId: 'pod-1',
      status: 'dissolved',
      reason: 'few_intros',
      connections: 0,
      groups: [],
    });
    expect(argsOf(0, 'for')).toEqual(['update']);
    expect(argsOf(3, 'set')![0]).toEqual({
      status: 'dissolved',
      dissolveReason: 'few_intros',
      endedAt: AFTER_DEADLINE,
      revealedAt: AFTER_DEADLINE,
    });
    // only an active, unrevealed pod is updated
    expect(toSqlText(argsOf(3, 'where')![0])).toBe(
      '("pods"."id" = $1 and "pods"."status" = $2 and "pods"."revealed_at" is null)',
    );
    expect(methodsOf(queries)).toEqual(['select', 'select', 'select', 'update', 'insert']);
    expect(argsOf(4, 'values')![0]).toEqual({
      conversationId: 'conv-1',
      kind: 'system',
      body: endedMessage({ status: 'dissolved', reason: 'few_intros' }),
    });
  });

  it('dissolves when too few members remain, and leavers are left out of the reveal', async () => {
    const { db, argsOf } = fakeDb([
      [podRow()],
      [member('a'), member('b'), member('c', true, true), member('d', true, true)],
      [...mutual('a', 'b'), ...mutual('a', 'c')],
      [{ id: 'pod-1' }],
      [],
      [{ conversationId: 'id-1' }],
      [],
      [],
    ]);

    const outcome = await endPod(db as Db, 'pod-1', FORMED, FORMED, { newId: counter() });

    expect(outcome).toMatchObject({ status: 'dissolved', reason: 'too_few_members' });
    expect(outcome?.connections).toBe(1);
    expect(argsOf(4, 'values')![0]).toEqual([{ id: 'id-1', kind: 'direct' }]);
    expect(argsOf(5, 'values')![0]).toEqual([
      { userAId: 'a', userBId: 'b', podId: 'pod-1', conversationId: 'id-1' },
    ]);
    expect(argsOf(5, 'onConflictDoNothing')).toBeDefined();
    expect(argsOf(6, 'values')![0]).toEqual([
      { conversationId: 'id-1', userId: 'a' },
      { conversationId: 'id-1', userId: 'b' },
    ]);
    expect(argsOf(7, 'values')![0]).toMatchObject({ kind: 'system' });
  });

  it('closes a pod and saves mutual picks and maximal groups, each with its own chat', async () => {
    // {a,b,c} and {a,b,d} are all-mutual; c–d isn't, so two groups. e picked nobody back.
    const { db, queries, argsOf } = fakeDb([
      [podRow()],
      [member('a'), member('b'), member('c'), member('d'), member('e')],
      [
        ...mutual('a', 'b'),
        ...mutual('a', 'c'),
        ...mutual('b', 'c'),
        ...mutual('a', 'd'),
        ...mutual('b', 'd'),
        { pickerId: 'e', pickedId: 'a' },
        { pickerId: 'c', pickedId: 'd' },
      ],
      [{ id: 'pod-1' }],
      [],
      [1, 2, 3, 4, 5].map((n) => ({ conversationId: `id-${n}` })),
    ]);

    const outcome = await endPod(db as Db, 'pod-1', CLOSES, CLOSES, { newId: counter() });

    expect(outcome).toEqual({
      podId: 'pod-1',
      status: 'closed',
      reason: null,
      connections: 5,
      groups: [3, 3],
    });
    expect(methodsOf(queries)).toEqual([
      'select',
      'select',
      'select',
      'update',
      // 1-on-1 chats, connections, chat members
      ...['insert', 'insert', 'insert'],
      // group chats, chat members, groups, group members
      ...['insert', 'insert', 'insert', 'insert'],
      // the system message
      'insert',
    ]);
    expect(argsOf(4, 'values')![0]).toEqual(
      [1, 2, 3, 4, 5].map((n) => ({ id: `id-${n}`, kind: 'direct' })),
    );
    expect(argsOf(5, 'values')![0]).toEqual([
      { userAId: 'a', userBId: 'b', podId: 'pod-1', conversationId: 'id-1' },
      { userAId: 'a', userBId: 'c', podId: 'pod-1', conversationId: 'id-2' },
      { userAId: 'a', userBId: 'd', podId: 'pod-1', conversationId: 'id-3' },
      { userAId: 'b', userBId: 'c', podId: 'pod-1', conversationId: 'id-4' },
      { userAId: 'b', userBId: 'd', podId: 'pod-1', conversationId: 'id-5' },
    ]);
    expect(argsOf(6, 'values')![0]).toHaveLength(10);
    expect(argsOf(7, 'values')![0]).toEqual([
      { id: 'id-7', kind: 'group' },
      { id: 'id-9', kind: 'group' },
    ]);
    expect(argsOf(8, 'values')![0]).toEqual([
      { conversationId: 'id-7', userId: 'a' },
      { conversationId: 'id-7', userId: 'b' },
      { conversationId: 'id-7', userId: 'c' },
      { conversationId: 'id-9', userId: 'a' },
      { conversationId: 'id-9', userId: 'b' },
      { conversationId: 'id-9', userId: 'd' },
    ]);
    expect(argsOf(9, 'values')![0]).toEqual([
      { id: 'id-6', podId: 'pod-1', conversationId: 'id-7' },
      { id: 'id-8', podId: 'pod-1', conversationId: 'id-9' },
    ]);
    expect(argsOf(10, 'values')![0]).toEqual([
      { groupId: 'id-6', userId: 'a' },
      { groupId: 'id-6', userId: 'b' },
      { groupId: 'id-6', userId: 'c' },
      { groupId: 'id-8', userId: 'a' },
      { groupId: 'id-8', userId: 'b' },
      { groupId: 'id-8', userId: 'd' },
    ]);
    expect(argsOf(11, 'values')![0]).toMatchObject({
      body: 'This pod has closed. Check Home for your reveal.',
    });
  });

  it('makes one group of four when all four picked each other', async () => {
    const ids = ['a', 'b', 'c', 'd'];
    const picks = ids.flatMap((x, i) => ids.slice(i + 1).flatMap((y) => mutual(x, y)));
    const { db, argsOf } = fakeDb([
      [podRow()],
      ids.map((id) => member(id)),
      picks,
      [{ id: 'pod-1' }],
      [],
      [1, 2, 3, 4, 5, 6].map((n) => ({ conversationId: `id-${n}` })),
    ]);

    const outcome = await endPod(db as Db, 'pod-1', CLOSES, CLOSES, { newId: counter() });

    expect(outcome).toMatchObject({ connections: 6, groups: [4] });
    expect(argsOf(7, 'values')![0]).toEqual([{ id: 'id-8', kind: 'group' }]);
    expect(argsOf(8, 'values')![0]).toHaveLength(4);
    expect(argsOf(10, 'values')![0]).toHaveLength(4);
  });

  it('opens no second chat for a pair that was already connected', async () => {
    const { db, queries, argsOf } = fakeDb([
      [podRow()],
      [member('a'), member('b'), member('c')],
      [...mutual('a', 'b'), ...mutual('a', 'c')],
      [{ id: 'pod-1' }],
      [],
      [{ conversationId: 'id-2' }], // a–b conflicted, so only a–c was saved
    ]);

    await endPod(db as Db, 'pod-1', CLOSES, CLOSES, { newId: counter() });

    expect(methodsOf(queries).slice(4)).toEqual(['insert', 'insert', 'delete', 'insert', 'insert']);
    expect(toSqlParams(argsOf(6, 'where')![0])).toEqual(['id-1']);
    expect(argsOf(7, 'values')![0]).toEqual([
      { conversationId: 'id-2', userId: 'a' },
      { conversationId: 'id-2', userId: 'c' },
    ]);
  });

  it('does nothing to a pod that already ended', async () => {
    const { db, queries } = fakeDb([[podRow({ status: 'closed' })]]);
    expect(await endPod(db as Db, 'pod-1', CLOSES, CLOSES)).toBeNull();
    expect(queries).toHaveLength(1);
  });

  it('does nothing to a pod that is gone', async () => {
    const { db, queries } = fakeDb([[]]);
    expect(await endPod(db as Db, 'pod-1', CLOSES, CLOSES)).toBeNull();
    expect(queries).toHaveLength(1);
  });

  it('re-checks under the lock: a pod no longer due is left alone', async () => {
    // the scan saw one intro, but a second one landed before the lock
    const { db, queries } = fakeDb([[podRow()], [member('a'), member('b'), member('c', false)]]);
    expect(await endPod(db as Db, 'pod-1', AFTER_DEADLINE, AFTER_DEADLINE)).toBeNull();
    expect(methodsOf(queries)).toEqual(['select', 'select']);
  });

  it('writes no reveal if another run already revealed the pod', async () => {
    const { db, queries } = fakeDb([
      [podRow()],
      [member('a'), member('b'), member('c')],
      mutual('a', 'b'),
      [], // the guarded update matched nothing
    ]);
    expect(await endPod(db as Db, 'pod-1', CLOSES, CLOSES)).toBeNull();
    expect(methodsOf(queries)).toEqual(['select', 'select', 'select', 'update']);
  });

  it('works out the outcome without locking or writing in a dry run', async () => {
    const { db, queries, argsOf } = fakeDb([
      [podRow()],
      [member('a'), member('b'), member('c')],
      mutual('a', 'b'),
    ]);
    const outcome = await endPod(db as Db, 'pod-1', CLOSES, CLOSES, { dryRun: true });
    expect(outcome).toMatchObject({ status: 'closed', connections: 1 });
    expect(argsOf(0, 'for')).toBeUndefined();
    expect(methodsOf(queries)).toEqual(['select', 'select', 'select']);
  });
});

describe('endPod pushes', () => {
  it('tells members who stayed that a dissolved pod ended, without blame', async () => {
    const { db } = fakeDb([
      [podRow()],
      [member('a'), member('b', false), member('c', false), member('d', false, true)],
      [],
      [{ id: 'pod-1' }],
      [],
    ]);
    const pushes: Push[] = [];
    await endPod(db as Db, 'pod-1', AFTER_DEADLINE, AFTER_DEADLINE, { pushes });
    expect(pushes).toEqual([
      {
        userIds: ['a', 'b', 'c'],
        title: 'Your pod has ended',
        body: expect.stringMatching(/not enough intros/i),
        data: { kind: 'pod_dissolved', podId: 'pod-1' },
      },
    ]);
  });

  it('has its own copy for a pod with too few members', async () => {
    const { db } = fakeDb([
      [podRow()],
      [member('a'), member('b'), member('c', true, true)],
      [],
      [{ id: 'pod-1' }],
      [],
    ]);
    const pushes: Push[] = [];
    await endPod(db as Db, 'pod-1', FORMED, FORMED, { pushes });
    expect(pushes).toEqual([
      expect.objectContaining({
        userIds: ['a', 'b'],
        body: expect.stringMatching(/too small/),
        data: { kind: 'pod_dissolved', podId: 'pod-1' },
      }),
    ]);
  });

  it('tells reveal-eligible members of a closed pod their reveal is ready', async () => {
    const { db } = fakeDb([
      [podRow()],
      [member('a'), member('b'), member('c'), member('d', false), member('e', true, true)],
      [],
      [{ id: 'pod-1' }],
      [],
    ]);
    const pushes: Push[] = [];
    await endPod(db as Db, 'pod-1', CLOSES, CLOSES, { pushes });
    expect(pushes).toEqual([
      {
        userIds: ['a', 'b', 'c'],
        title: 'See who you connected with',
        body: expect.any(String),
        data: { kind: 'reveal_ready', podId: 'pod-1' },
      },
    ]);
  });

  it('collects nothing in a dry run or when another run ended the pod', async () => {
    const pushes: Push[] = [];
    const dry = fakeDb([[podRow()], [member('a'), member('b'), member('c')], []]);
    await endPod(dry.db as Db, 'pod-1', CLOSES, CLOSES, { dryRun: true, pushes });
    const raced = fakeDb([[podRow()], [member('a'), member('b'), member('c')], [], []]);
    await endPod(raced.db as Db, 'pod-1', CLOSES, CLOSES, { pushes });
    expect(pushes).toEqual([]);
  });
});

describe('endDuePods', () => {
  it('ends each due pod and reports the ones it ended', async () => {
    const due = { introDeadline: DEADLINE, closesAt: CLOSES };
    const { db } = fakeDb([
      [
        { id: 'pod-1', ...due },
        { id: 'pod-2', ...due },
      ],
      [], // no members: both are below the minimum
      // pod-1 ends
      [podRow({ id: 'pod-1' })],
      [],
      [],
      [{ id: 'pod-1' }],
      [],
      // pod-2 was ended by someone else in the meantime
      [podRow({ id: 'pod-2', status: 'dissolved' })],
    ]);

    const ended = await endDuePods(db as Db, FORMED);

    expect(ended).toEqual([
      {
        podId: 'pod-1',
        status: 'dissolved',
        reason: 'too_few_members',
        connections: 0,
        groups: [],
      },
    ]);
  });
});
