import { describe, expect, it, vi } from 'vitest';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';
import type { Database } from '../db/index.ts';
import { nextDropRow, runDueDrops } from './run.ts';
import { podsCloseAt } from './schedule.ts';
import type { SendPushes } from '../push/send.ts';

const fakeSend = () => vi.fn<SendPushes>(async () => {});

// Thu Dec 24 2026, 7pm PST
const DROP_AT = new Date('2026-12-25T03:00:00Z');
const NOW = new Date('2026-12-25T03:05:00Z');
const CLOSES_AT = podsCloseAt(DROP_AT);

/** fakeDb, with transactions running their callback against the same fake. */
function fakeJobDb(results: unknown[][]) {
  const fake = fakeDb(results);
  const db = new Proxy(fake.db as Record<string, unknown>, {
    get: (target, prop) =>
      prop === 'transaction'
        ? (work: (tx: unknown) => Promise<unknown>) => work(fake.db)
        : target[prop as string],
  }) as unknown as Database;
  return { ...fake, db };
}

const readyUser = (id: string) => ({
  id,
  birthdate: '1998-06-01',
  gender: 'woman',
  openToGenders: ['woman', 'man', 'nonbinary'],
  energy: 'in_between',
  neighborhood: 'ballard',
  profileCompletedAt: new Date('2026-12-01T00:00:00Z'),
});

const catalogRows = [
  [{ id: 1, slug: 'hiking', name: 'Hiking' }],
  [{ slug: 'outdoors', name: 'Outdoors' }],
  [{ slug: 'planner', name: 'Planner' }],
];

const loadRows = (userIds: string[]) => [
  userIds.map(readyUser),
  userIds.map((userId) => ({ userId, slug: 'hiking', category: 'outdoors' })),
  [],
  [],
  [],
  ...catalogRows,
];

const methodsOf = (queries: { method: string }[][]) => queries.map((q) => q[0].method);

describe('nextDropRow', () => {
  it('schedules the following Thursday and closes its pods an hour before the one after', () => {
    expect(nextDropRow(DROP_AT)).toEqual({
      scheduledAt: new Date('2027-01-01T03:00:00Z'),
      podsCloseAt: new Date('2027-01-08T02:00:00Z'),
    });
  });
});

describe('runDueDrops', () => {
  it('runs a due drop, saves its pod and schedules the next drop', async () => {
    const { db, queries, argsOf } = fakeJobDb([
      [{ id: 'drop-1' }], // due drops
      [{ locked: true }], // advisory lock
      [{ id: 'drop-1', scheduledAt: DROP_AT, podsCloseAt: CLOSES_AT }], // locked row
      [], // active pods to end
      ...loadRows(['u1', 'u2', 'u3']),
      [], // drop_entries
      [], // conversations
      [], // pods
      [], // pod_members
      [], // conversation_members
      [], // pod_interests
      [], // complete the drop
      [], // next drop
      [{ scheduledAt: new Date('2027-01-01T03:00:00Z') }], // pending drop
    ]);

    const send = fakeSend();
    const summary = await runDueDrops(NOW, db, { send });

    expect(summary).toEqual({
      drops: [
        {
          dropId: 'drop-1',
          scheduledAt: DROP_AT,
          status: 'completed',
          stats: expect.objectContaining({ entrants: 3, matched: 3, unmatched: 0 }),
        },
      ],
      nextDropAt: new Date('2027-01-01T03:00:00Z'),
    });

    // the due-drop query and the row lock
    expect(toSqlText(argsOf(0, 'where')![0])).toMatch(
      /"scheduled_at" <= \$1 and "drops"."completed_at" is null/,
    );
    expect(argsOf(2, 'for')).toEqual(['update', { skipLocked: true }]);

    // pods due to end are found before the drop loads who is free
    expect(queries[3][0].method).toBe('select');
    expect(toSqlText(argsOf(3, 'where')![0])).toMatch(/"pods"."status" = \$1/);

    const writes = queries.slice(12);
    expect(methodsOf(writes)).toEqual([
      'insert',
      'insert',
      'insert',
      'insert',
      'insert',
      'insert',
      'update',
      'insert',
      'select',
    ]);

    const values = (index: number) => argsOf(12 + index, 'values')![0] as Record<string, unknown>[];
    expect(values(0)).toHaveLength(3);
    expect(values(0)[0]).toMatchObject({ dropId: 'drop-1', status: 'matched', priority: 0 });

    const [conversation] = values(1);
    expect(conversation.kind).toBe('pod');
    expect(values(2)).toEqual([
      expect.objectContaining({
        dropId: 'drop-1',
        conversationId: conversation.id,
        city: 'Seattle',
        pass: 3,
        headline: 'You all like Hiking!',
        introDeadline: new Date('2026-12-27T03:05:00Z'),
        closesAt: CLOSES_AT,
      }),
    ]);
    expect(
      values(3)
        .map((m) => m.userId)
        .sort(),
    ).toEqual(['u1', 'u2', 'u3']);
    expect(values(4).every((m) => m.conversationId === conversation.id)).toBe(true);
    expect(values(5)).toEqual([{ podId: values(2)[0].id, interestId: 1 }]);

    expect(argsOf(18, 'set')![0]).toEqual({
      completedAt: NOW,
      stats: expect.objectContaining({ entrants: 3 }),
    });
    expect(argsOf(19, 'values')![0]).toEqual(nextDropRow(DROP_AT));
    expect(argsOf(19, 'onConflictDoNothing')).toBeDefined();

    // every member hears about the new pod, once the drop is saved
    expect(send).toHaveBeenCalledOnce();
    const [push] = send.mock.calls[0][0];
    expect({ ...push, userIds: [...push.userIds].sort() }).toEqual({
      userIds: ['u1', 'u2', 'u3'],
      title: 'Your pod is here',
      body: 'You all like Hiking!',
      data: { kind: 'pod_dropped', podId: values(2)[0].id, conversationId: conversation.id },
    });
  });

  it('closes the pods of a drop run past its close time before the next drop from now', async () => {
    // the Dec 24 drop, first run on Wed Jan 6, after its pods should have closed (Dec 31, 6pm)
    const late = new Date('2027-01-06T20:00:00Z');
    const { db, argsOf } = fakeJobDb([
      [{ id: 'drop-1' }],
      [{ locked: true }],
      [{ id: 'drop-1', scheduledAt: DROP_AT, podsCloseAt: CLOSES_AT }],
      [],
      ...loadRows(['u1', 'u2', 'u3']),
      [], // drop_entries
      [], // conversations
      [], // pods
      [], // pod_members
      [], // conversation_members
      [], // pod_interests
      [], // complete the drop
      [], // next drop
      [{ scheduledAt: new Date('2027-01-01T03:00:00Z') }],
    ]);

    await runDueDrops(late, db, { send: fakeSend() });

    // Thu Jan 7, 6pm Pacific, which also caps the 48-hour intro window
    const closesAt = new Date('2027-01-08T02:00:00Z');
    expect(argsOf(14, 'values')![0]).toEqual([
      expect.objectContaining({ closesAt, introDeadline: closesAt }),
    ]);
  });

  it('ends expired pods w/ their reveal before loading who is free', async () => {
    const posted = new Date('2026-12-18T04:00:00Z');
    const members = ['u1', 'u2', 'u3'].map((userId) => ({
      userId,
      introPostedAt: posted,
      leftAt: null,
    }));
    const { db, queries, argsOf } = fakeJobDb([
      [{ id: 'drop-1' }],
      [{ locked: true }],
      [{ id: 'drop-1', scheduledAt: DROP_AT, podsCloseAt: CLOSES_AT }],
      // active pods: one closed an hour before the drop
      [{ id: 'old', introDeadline: posted, closesAt: new Date('2026-12-25T02:00:00Z') }],
      members.map((m) => ({ podId: 'old', ...m })),
      // endPod: locked row, members, picks
      [
        {
          id: 'old',
          status: 'active',
          introDeadline: posted,
          closesAt: new Date('2026-12-25T02:00:00Z'),
          conversationId: 'c-old',
        },
      ],
      members,
      [
        { pickerId: 'u1', pickedId: 'u2' },
        { pickerId: 'u2', pickedId: 'u1' },
      ],
      [{ id: 'old' }], // ended
      [], // connections
      [], // system message
      ...loadRows([]),
      [], // complete the drop
      [], // next drop
      [{ scheduledAt: new Date('2027-01-01T03:00:00Z') }],
    ]);

    const send = fakeSend();
    await runDueDrops(NOW, db, { send });

    expect(argsOf(5, 'for')).toEqual(['update']);
    expect(argsOf(8, 'set')![0]).toEqual({
      status: 'closed',
      dissolveReason: null,
      endedAt: NOW,
      revealedAt: NOW,
    });
    expect(argsOf(9, 'values')![0]).toEqual([{ userAId: 'u1', userBId: 'u2', podId: 'old' }]);
    expect(argsOf(10, 'values')![0]).toMatchObject({ conversationId: 'c-old', kind: 'system' });
    // then the drop loads users
    expect(queries[11][0].method).toBe('select');
    // the pod it ended gets its reveal push with the drop's
    expect(send).toHaveBeenCalledWith([
      expect.objectContaining({
        userIds: ['u1', 'u2', 'u3'],
        data: { kind: 'reveal_ready', podId: 'old' },
      }),
    ]);
  });

  it('sends nothing when the drop’s transaction fails', async () => {
    const fake = fakeDb([[{ id: 'drop-1' }]]);
    const db = new Proxy(fake.db as Record<string, unknown>, {
      get: (target, prop) =>
        prop === 'transaction'
          ? async () => {
              throw new Error('commit failed');
            }
          : target[prop as string],
    }) as unknown as Database;
    const send = fakeSend();
    await expect(runDueDrops(NOW, db, { send })).rejects.toThrow('commit failed');
    expect(send).not.toHaveBeenCalled();
  });

  it('records an unmatched entrant without creating pods', async () => {
    const { db, queries, argsOf } = fakeJobDb([
      [{ id: 'drop-1' }],
      [{ locked: true }],
      [{ id: 'drop-1', scheduledAt: DROP_AT, podsCloseAt: CLOSES_AT }],
      [],
      ...loadRows(['u1']),
      [], // drop_entries
      [], // complete the drop
      [], // next drop
      [{ scheduledAt: new Date('2027-01-01T03:00:00Z') }],
    ]);

    const send = fakeSend();
    const summary = await runDueDrops(NOW, db, { send });

    expect(summary.drops[0]).toMatchObject({ stats: { entrants: 1, matched: 0, unmatched: 1 } });
    expect(send).not.toHaveBeenCalled();
    expect(methodsOf(queries.slice(12))).toEqual(['insert', 'update', 'insert', 'select']);
    expect(argsOf(12, 'values')![0]).toEqual([
      expect.objectContaining({ userId: 'u1', status: 'unmatched' }),
    ]);
  });

  it('skips a drop another run has locked or finished', async () => {
    const { db, queries } = fakeJobDb([
      [{ id: 'drop-1' }],
      [{ locked: true }],
      [], // the row lock is taken
      [{ scheduledAt: new Date('2027-01-01T03:00:00Z') }],
    ]);

    const summary = await runDueDrops(NOW, db);

    expect(summary.drops).toEqual([{ dropId: 'drop-1', status: 'skipped' }]);
    expect(methodsOf(queries)).toEqual(['select', 'execute', 'select', 'select']);
  });

  it('skips while another drop holds the job lock, writing nothing', async () => {
    const { db, queries } = fakeJobDb([
      [{ id: 'drop-1' }],
      [{ locked: false }],
      [{ scheduledAt: new Date('2027-01-01T03:00:00Z') }],
    ]);

    const summary = await runDueDrops(NOW, db);

    expect(summary.drops).toEqual([{ dropId: 'drop-1', status: 'skipped' }]);
    expect(methodsOf(queries)).toEqual(['select', 'execute', 'select']);
  });

  it('creates the next drop from now when none is pending', async () => {
    const { db, argsOf } = fakeJobDb([
      [], // nothing due
      [], // nothing pending
      [], // insert
      [{ scheduledAt: new Date('2027-01-01T03:00:00Z') }],
    ]);

    const summary = await runDueDrops(NOW, db);

    expect(argsOf(2, 'values')![0]).toEqual(nextDropRow(NOW));
    expect(argsOf(2, 'onConflictDoNothing')).toBeDefined();
    expect(summary).toEqual({ drops: [], nextDropAt: new Date('2027-01-01T03:00:00Z') });
  });

  it('leaves an existing pending drop alone', async () => {
    const { db, queries } = fakeJobDb([[], [{ scheduledAt: new Date('2027-01-01T03:00:00Z') }]]);

    await runDueDrops(NOW, db);

    expect(methodsOf(queries)).toEqual(['select', 'select']);
  });
});
