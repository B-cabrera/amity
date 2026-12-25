import { describe, expect, it, vi } from 'vitest';
import { CHAT_PUSH_COOLDOWN_MS } from '@amity/validation';
import { fakeDb, toSqlParams, toSqlText } from '../../test/fakeDb.ts';
import { FALLBACK_SENDER_NAME, pushChatMessage } from './chat.ts';
import { CHAT_PREVIEW_MAX, preview } from './events.ts';
import type { SendPushes } from './send.ts';

const NOW = new Date('2026-12-26T18:05:00Z');
const CLOSES = new Date('2027-01-01T02:00:00Z');
const POSTED = new Date('2026-12-25T04:00:00Z');
const podId = '6f1c2d3e-0000-4000-8000-000000000001';
const conversationId = '6f1c2d3e-0000-4000-8000-000000000002';

const row = (userId: string, overrides: Record<string, unknown> = {}) => ({
  podId,
  status: 'active',
  closesAt: CLOSES,
  userId,
  introPostedAt: POSTED,
  leftAt: null,
  firstName: userId.toUpperCase(),
  ...overrides,
});

const message = { conversationId, senderId: 'sender', body: 'Anyone up for tacos tonight?' };
const fakeSend = () => vi.fn<SendPushes>(async () => {});

describe('pushChatMessage', () => {
  it('pushes to podmates who can read the chat, never the sender, leavers or the locked-out', async () => {
    const { db, argsOf } = fakeDb([
      [
        row('sender', { firstName: 'Sam' }),
        row('reader'),
        row('reader2'),
        row('no-intro', { introPostedAt: null }),
        row('left', { leftAt: POSTED }),
      ],
      [{ userId: 'reader' }, { userId: 'reader2' }],
    ]);
    const send = fakeSend();

    await pushChatMessage(message, { db: db as never, now: NOW, send });

    expect(toSqlText(argsOf(0, 'where')![0])).toBe('"pods"."conversation_id" = $1');
    // only the eligible members are offered to the cooldown claim
    expect(toSqlParams(argsOf(1, 'where')![0]).slice(0, 3)).toEqual([podId, 'reader', 'reader2']);
    expect(send).toHaveBeenCalledWith([
      {
        userIds: ['reader', 'reader2'],
        title: 'Sam',
        body: 'Anyone up for tacos tonight?',
        data: { kind: 'chat_message', podId, conversationId },
      },
    ]);
  });

  it('rate-limits w/ one guarded update and pushes only to the members it returns', async () => {
    const { db, argsOf } = fakeDb([
      [row('sender'), row('fresh'), row('cooling')],
      [{ userId: 'fresh' }],
    ]);
    const send = fakeSend();

    await pushChatMessage(message, { db: db as never, now: NOW, send });

    expect(argsOf(1, 'set')![0]).toEqual({ lastChatPushAt: NOW });
    const where = argsOf(1, 'where')![0];
    expect(toSqlText(where)).toBe(
      '("pod_members"."pod_id" = $1 and "pod_members"."user_id" in ($2, $3) and ("pod_members"."last_chat_push_at" is null or "pod_members"."last_chat_push_at" <= $4))',
    );
    // the cutoff is sent as an ISO timestamp, never as Date.toString()
    expect(toSqlParams(where)[3]).toBe(
      new Date(NOW.getTime() - CHAT_PUSH_COOLDOWN_MS).toISOString(),
    );
    expect(argsOf(1, 'returning')).toBeDefined();
    expect(send.mock.calls[0][0][0].userIds).toEqual(['fresh']);
  });

  it('sends nothing when everyone is cooling down', async () => {
    const { db } = fakeDb([[row('sender'), row('reader')], []]);
    const send = fakeSend();
    await pushChatMessage(message, { db: db as never, now: NOW, send });
    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing, and claims nothing, for a pod that is over or a chat that is not a pod', async () => {
    for (const rows of [
      [row('sender', { status: 'closed' }), row('reader', { status: 'closed' })],
      [row('sender', { closesAt: NOW }), row('reader', { closesAt: NOW })],
      [],
    ]) {
      const { db, queries } = fakeDb([rows]);
      const send = fakeSend();
      await pushChatMessage(message, { db: db as never, now: NOW, send });
      expect(queries).toHaveLength(1);
      expect(send).not.toHaveBeenCalled();
    }
  });

  it('claims nothing when nobody else can read the chat', async () => {
    const { db, queries } = fakeDb([[row('sender'), row('no-intro', { introPostedAt: null })]]);
    const send = fakeSend();
    await pushChatMessage(message, { db: db as never, now: NOW, send });
    expect(queries).toHaveLength(1);
    expect(send).not.toHaveBeenCalled();
  });

  it('falls back to a generic title when the sender has no first name', async () => {
    const { db } = fakeDb([
      [row('sender', { firstName: null }), row('reader')],
      [{ userId: 'reader' }],
    ]);
    const send = fakeSend();
    await pushChatMessage(message, { db: db as never, now: NOW, send });
    expect(send.mock.calls[0][0][0].title).toBe(FALLBACK_SENDER_NAME);
  });

  it('never rejects, whatever fails', async () => {
    const brokenDb = {
      select: () => {
        throw new Error('db down');
      },
    };
    await expect(
      pushChatMessage(message, { db: brokenDb as never, now: NOW, send: fakeSend() }),
    ).resolves.toBeUndefined();

    const { db } = fakeDb([[row('sender'), row('reader')], [{ userId: 'reader' }]]);
    const failingSend = vi.fn<SendPushes>(async () => {
      throw new Error('boom');
    });
    await expect(
      pushChatMessage(message, { db: db as never, now: NOW, send: failingSend }),
    ).resolves.toBeUndefined();
  });
});

describe('preview', () => {
  it('keeps short text and cuts long text to the limit with an ellipsis', () => {
    expect(preview('  hi  ')).toBe('hi');
    const cut = preview('a'.repeat(300));
    expect(Array.from(cut)).toHaveLength(CHAT_PREVIEW_MAX);
    expect(cut.endsWith('…')).toBe(true);
    expect(preview('x'.repeat(CHAT_PREVIEW_MAX))).toBe('x'.repeat(CHAT_PREVIEW_MAX));
  });

  it('never splits an emoji', () => {
    const cut = preview('😀'.repeat(200));
    expect(cut).toBe(`${'😀'.repeat(CHAT_PREVIEW_MAX - 1)}…`);
  });
});
