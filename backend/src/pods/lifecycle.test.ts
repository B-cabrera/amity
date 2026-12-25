import { describe, expect, it, vi } from 'vitest';
import { INTRO_REMINDER_BEFORE_MS } from '@amity/validation';
import { fakeDb, toSqlParams, toSqlText } from '../../test/fakeDb.ts';
import type { Database } from '../db/index.ts';
import { DAILY_PROMPTS, EASY_DAILY_PROMPTS } from './dailyPrompts.ts';
import { endedMessage } from './end.ts';
import { claimIntroReminders, planDailyPrompts, runLifecycle } from './lifecycle.ts';
import type { SendPushes } from '../push/send.ts';

const fakeSend = () => vi.fn<SendPushes>(async () => {});

// Sat Dec 26 2026, 10:05am PST
const NOW = new Date('2026-12-26T18:05:00Z');
// formed Thu Dec 24, 7pm PST; closes Thu Dec 31, 6pm PST
const FORMED = new Date('2026-12-25T03:00:00Z');
const DEADLINE = new Date('2026-12-27T03:00:00Z');
const CLOSES = new Date('2027-01-01T02:00:00Z');
const POSTED = new Date('2026-12-25T04:00:00Z');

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

const methodsOf = (queries: { method: string }[][]) => queries.map((q) => q[0].method);
const sqlOf = (query: { method: string; args: unknown[] }[]) => toSqlText(query[0].args[0]);

const openPod = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  conversationId: `conv-${id}`,
  createdAt: FORMED,
  closesAt: CLOSES,
  ...overrides,
});

describe('runLifecycle', () => {
  it('skips, writing nothing, while another run holds the lock', async () => {
    const { db, queries } = fakeJobDb([[{ locked: false }]]);
    expect(await runLifecycle(NOW, db)).toEqual({ status: 'skipped' });
    expect(methodsOf(queries)).toEqual(['execute']);
    expect(sqlOf(queries[0])).toMatch(/pg_try_advisory_xact_lock/);
  });

  it('ends due pods, then posts the day’s prompt in the pods still open', async () => {
    const { db, queries, argsOf } = fakeJobDb([
      [{ locked: true }],
      // findEndingPods: pod-small is down to one member
      [
        { id: 'pod-ok', introDeadline: DEADLINE, closesAt: CLOSES },
        { id: 'pod-small', introDeadline: DEADLINE, closesAt: CLOSES },
      ],
      [
        ...['a', 'b', 'c'].map(() => ({
          podId: 'pod-ok',
          introPostedAt: POSTED,
          leftAt: null,
        })),
        { podId: 'pod-small', introPostedAt: POSTED, leftAt: null },
        { podId: 'pod-small', introPostedAt: POSTED, leftAt: POSTED },
      ],
      // endPod(pod-small)
      [
        {
          id: 'pod-small',
          status: 'active',
          introDeadline: DEADLINE,
          closesAt: CLOSES,
          conversationId: 'conv-pod-small',
        },
      ],
      [
        { userId: 'x', introPostedAt: POSTED, leftAt: null },
        { userId: 'y', introPostedAt: POSTED, leftAt: POSTED },
      ],
      [],
      [{ id: 'pod-small' }],
      [],
      // planDailyPrompts
      [openPod('pod-ok')],
      [
        { podId: 'pod-ok', userId: 'm1', introPostedAt: POSTED, energy: 'in_between' },
        { podId: 'pod-ok', userId: 'm2', introPostedAt: POSTED, energy: 'outgoing' },
        { podId: 'pod-ok', userId: 'm3', introPostedAt: null, energy: 'warm_up' },
      ],
      [
        // yesterday's prompt
        { conversationId: 'conv-pod-ok', body: DAILY_PROMPTS[0], createdAt: FORMED },
      ],
      [], // insert prompts
      [], // no intro reminders due
    ]);
    const send = fakeSend();

    const outcome = await runLifecycle(NOW, db, { send });

    expect(outcome).toEqual({
      status: 'completed',
      ended: [
        {
          podId: 'pod-small',
          status: 'dissolved',
          reason: 'too_few_members',
          connections: 0,
          groups: [],
        },
      ],
      prompts: [
        {
          podId: 'pod-ok',
          conversationId: 'conv-pod-ok',
          body: expect.any(String),
          recipientIds: ['m1', 'm2'],
        },
      ],
    });
    if (outcome.status !== 'completed') throw new Error('expected completed');
    const [prompt] = outcome.prompts;
    expect(DAILY_PROMPTS).toContain(prompt.body);
    expect(prompt.body).not.toBe(DAILY_PROMPTS[0]);

    expect(argsOf(7, 'values')![0]).toEqual({
      conversationId: 'conv-pod-small',
      kind: 'system',
      body: endedMessage({ status: 'dissolved', reason: 'too_few_members' }),
    });
    // open pods: active and not past their close time
    expect(toSqlText(argsOf(8, 'where')![0])).toBe(
      '("pods"."status" = $1 and "pods"."closes_at" > $2)',
    );
    expect(argsOf(11, 'values')![0]).toEqual([
      { conversationId: 'conv-pod-ok', kind: 'prompt', body: prompt.body, createdAt: NOW },
    ]);
    expect(methodsOf(queries)[12]).toBe('update'); // the intro reminder claim
    expect(queries).toHaveLength(13);

    // pushed once, after the transaction: the dissolve to x (y left), the prompt to those with intros
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][0]).toEqual([
      expect.objectContaining({
        userIds: ['x'],
        data: { kind: 'pod_dissolved', podId: 'pod-small' },
      }),
      {
        userIds: ['m1', 'm2'],
        title: 'Today’s prompt',
        body: prompt.body,
        data: { kind: 'daily_prompt', podId: 'pod-ok', conversationId: 'conv-pod-ok' },
      },
    ]);
  });

  it('does nothing when no pod is active', async () => {
    const { db, queries } = fakeJobDb([[{ locked: true }], [], []]);
    const send = fakeSend();
    expect(await runLifecycle(NOW, db, { send })).toEqual({
      status: 'completed',
      ended: [],
      prompts: [],
    });
    expect(methodsOf(queries)).toEqual(['execute', 'select', 'select', 'update']);
    expect(send).not.toHaveBeenCalled();
  });

  it('sends intro reminders it claimed', async () => {
    const { db } = fakeJobDb([
      [{ locked: true }],
      [], // no pods to end
      [], // no open pods for prompts
      [{ podId: 'pod-1', conversationId: 'conv-1' }], // claimed
      [{ podId: 'pod-1', userId: 'late' }],
    ]);
    const send = fakeSend();
    await runLifecycle(NOW, db, { send });
    expect(send).toHaveBeenCalledWith([
      {
        userIds: ['late'],
        title: 'Your intro is due soon',
        body: 'Post it so your pod stays together.',
        data: { kind: 'intro_reminder', podId: 'pod-1', conversationId: 'conv-1' },
      },
    ]);
  });

  it('sends nothing when the transaction fails', async () => {
    const fake = fakeDb([]);
    const db = {
      transaction: async (work: (tx: unknown) => Promise<unknown>) => {
        await work(fake.db);
        throw new Error('commit failed');
      },
    } as unknown as Database;
    const send = fakeSend();
    await expect(runLifecycle(NOW, db, { send })).rejects.toThrow('commit failed');
    expect(send).not.toHaveBeenCalled();
  });

  it('reports without locking or writing in a dry run', async () => {
    const { db, queries } = fakeJobDb([
      [], // set transaction read only
      [{ id: 'pod-done', introDeadline: DEADLINE, closesAt: CLOSES }],
      [{ podId: 'pod-done', introPostedAt: POSTED, leftAt: null }],
      [
        {
          id: 'pod-done',
          status: 'active',
          introDeadline: DEADLINE,
          closesAt: CLOSES,
          conversationId: 'conv-pod-done',
        },
      ],
      [{ userId: 'x', introPostedAt: POSTED, leftAt: null }],
      [],
      // still reads as active, since nothing was written
      [openPod('pod-done'), openPod('pod-open')],
      [{ podId: 'pod-open', userId: 'z', introPostedAt: POSTED, energy: 'warm_up' }],
      [],
    ]);
    const send = fakeSend();

    const outcome = await runLifecycle(NOW, db, { dryRun: true, send });

    expect(outcome).toMatchObject({
      status: 'completed',
      ended: [{ podId: 'pod-done', status: 'dissolved' }],
      prompts: [{ podId: 'pod-open' }],
    });
    if (outcome.status !== 'completed') throw new Error('expected completed');
    expect(EASY_DAILY_PROMPTS).toContain(outcome.prompts[0].body);
    expect(sqlOf(queries[0])).toBe('set transaction read only');
    expect(methodsOf(queries).filter((m) => m !== 'select' && m !== 'execute')).toEqual([]);
    expect(queries.filter((q) => q[0].method === 'execute')).toHaveLength(1);
    // no reminder claim and no pushes
    expect(send).not.toHaveBeenCalled();
  });
});

describe('claimIntroReminders', () => {
  it('claims, in one guarded update, active pods whose deadline is under 12 hours away', async () => {
    const { db, queries, argsOf } = fakeDb([[]]);
    expect(await claimIntroReminders(db as never, NOW)).toEqual([]);
    expect(queries).toHaveLength(1);
    expect(argsOf(0, 'set')![0]).toEqual({ introRemindedAt: NOW });
    const where = argsOf(0, 'where')![0];
    expect(toSqlText(where)).toBe(
      '("pods"."status" = $1 and "pods"."intro_reminded_at" is null and "pods"."intro_deadline" > $2 and "pods"."intro_deadline" <= $3)',
    );
    // dates go through the column encoder, never as Date.toString()
    expect(toSqlParams(where)).toEqual([
      'active',
      NOW.toISOString(),
      new Date(NOW.getTime() + INTRO_REMINDER_BEFORE_MS).toISOString(),
    ]);
  });

  it('reminds only members who have not posted or left, per claimed pod', async () => {
    const { db, argsOf } = fakeDb([
      [
        { podId: 'p1', conversationId: 'c1' },
        { podId: 'p2', conversationId: 'c2' },
      ],
      [
        { podId: 'p1', userId: 'a' },
        { podId: 'p1', userId: 'b' },
      ],
    ]);
    const pushes = await claimIntroReminders(db as never, NOW);
    expect(toSqlText(argsOf(1, 'where')![0])).toBe(
      '("pod_members"."pod_id" in ($1, $2) and "pod_members"."intro_posted_at" is null and "pod_members"."left_at" is null)',
    );
    // p2 has nobody left to remind
    expect(pushes).toEqual([
      expect.objectContaining({
        userIds: ['a', 'b'],
        data: { kind: 'intro_reminder', podId: 'p1', conversationId: 'c1' },
      }),
    ]);
  });

  it('reminds a pod once: a later run whose claim matches nothing sends nothing', async () => {
    const send = fakeSend();
    const first = fakeJobDb([
      [{ locked: true }],
      [],
      [],
      [{ podId: 'pod-1', conversationId: 'conv-1' }],
      [{ podId: 'pod-1', userId: 'late' }],
    ]);
    await runLifecycle(NOW, first.db, { send });
    // intro_reminded_at is set now, so the guarded update returns no rows
    const second = fakeJobDb([[{ locked: true }], [], [], []]);
    await runLifecycle(new Date(NOW.getTime() + 5 * 60 * 1000), second.db, { send });
    expect(send).toHaveBeenCalledOnce();
    expect(second.queries).toHaveLength(4);
  });
});

describe('planDailyPrompts', () => {
  it('skips pods already prompted today and pods formed today', async () => {
    const { db } = fakeDb([
      [openPod('prompted'), openPod('new', { createdAt: new Date('2026-12-26T17:00:00Z') })],
      [],
      [
        {
          conversationId: 'conv-prompted',
          body: DAILY_PROMPTS[3],
          createdAt: new Date('2026-12-26T18:00:00Z'),
        },
      ],
    ]);
    expect(await planDailyPrompts(db as never, NOW)).toEqual([]);
  });

  it('reads members who have not left and prompts of kind prompt only', async () => {
    const { db, argsOf } = fakeDb([[openPod('p')], [], []]);
    await planDailyPrompts(db as never, NOW);
    expect(toSqlText(argsOf(1, 'where')![0])).toBe(
      '("pod_members"."pod_id" in ($1) and "pod_members"."left_at" is null)',
    );
    expect(toSqlText(argsOf(2, 'where')![0])).toBe(
      '("messages"."conversation_id" in ($1) and "messages"."kind" = $2)',
    );
  });
});
