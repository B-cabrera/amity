import { describe, expect, it, vi } from 'vitest';
import { CHAT_PUSH_COOLDOWN_MS } from '@amity/validation';
import { fakeDb, toSqlParams, toSqlText } from '../../test/fakeDb.ts';
import { pushChatMessage } from './chat.ts';
import { FALLBACK_CONNECTION_NAME } from './connectionChat.ts';
import type { SendPushes } from './send.ts';

const NOW = new Date('2027-01-02T18:05:00Z');
const podId = '6f1c2d3e-0000-4000-8000-000000000001';
const conversationId = '6f1c2d3e-0000-4000-8000-000000000002';
const message = { conversationId, senderId: 'sam', body: 'Tacos tonight?' };

const direct = (userId: string, firstName: string | null = 'Sam') => ({
  kind: 'direct',
  connectionPodId: podId,
  groupPodId: null,
  userId,
  firstName,
});
const group = (userId: string) => ({
  ...direct(userId),
  kind: 'group',
  connectionPodId: null,
  groupPodId: podId,
});

/** Runs the real entry point: the pod lookup finds nothing, so it isn't a pod chat. */
async function push(...results: unknown[][]) {
  const fake = fakeDb([[], ...results]);
  const send = vi.fn<SendPushes>(async () => {});
  await pushChatMessage(message, { db: fake.db as never, now: NOW, send });
  return { ...fake, send };
}

describe('pushes for chats opened by a reveal', () => {
  it('pushes every 1-on-1 message to the other person, with no cooldown', async () => {
    const { send, queries } = await push([direct('sam'), direct('ana')]);

    expect(send).toHaveBeenCalledExactlyOnceWith([
      {
        userIds: ['ana'],
        title: 'Sam',
        body: 'Tacos tonight?',
        data: { kind: 'chat_message', podId, conversationId },
      },
    ]);
    // the pod lookup and the members; nothing is claimed
    expect(queries).toHaveLength(2);
  });

  it('pushes a group message only to members whose cooldown has passed', async () => {
    const { send, argsOf } = await push(
      [group('sam'), group('ana'), group('ben')],
      [{ userId: 'ben' }],
    );

    expect(argsOf(2, 'set')![0]).toEqual({ lastChatPushAt: NOW });
    const where = argsOf(2, 'where')![0];
    expect(toSqlText(where)).toBe(
      '("conversation_members"."conversation_id" = $1 and "conversation_members"."user_id" in ($2, $3) and ("conversation_members"."last_chat_push_at" is null or "conversation_members"."last_chat_push_at" <= $4))',
    );
    expect(toSqlParams(where)).toEqual([
      conversationId,
      'ana',
      'ben',
      new Date(NOW.getTime() - CHAT_PUSH_COOLDOWN_MS).toISOString(),
    ]);
    expect(send.mock.calls[0]![0]).toMatchObject([
      { userIds: ['ben'], title: 'Sam in your group', data: { podId } },
    ]);
  });

  it('sends nothing when the whole group is cooling down', async () => {
    const { send } = await push([group('sam'), group('ana')], []);
    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing for an unknown chat or one with nobody else in it', async () => {
    expect((await push([])).send).not.toHaveBeenCalled();
    expect((await push([direct('sam')])).send).not.toHaveBeenCalled();
  });

  it('falls back to a generic title when the sender has no first name', async () => {
    const { send } = await push([direct('sam', null), direct('ana')]);
    expect(send.mock.calls[0]![0][0]!.title).toBe(FALLBACK_CONNECTION_NAME);
  });
});
