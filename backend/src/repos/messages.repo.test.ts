import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { MESSAGES_PAGE_SIZE } from '@amity/validation';
import { listMessages, sendMessage } from './messages.repo.ts';
import { messages } from '../db/schema.ts';
import { AmityError } from '../util/AmityError.ts';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';
import { startChatPush } from '../push/chat.ts';

const state = vi.hoisted(() => ({ rls: {} as object, admin: {} as object }));

vi.mock('../db/index.ts', () => ({
  get admin() {
    return state.admin;
  },
  dbAs: () => ({ rls: (work: (tx: object) => unknown) => work(state.rls) }),
}));
vi.mock('../push/chat.ts');

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };
const conversationId = '6f1c2d3e-0000-4000-8000-000000000001';
const clientId = '0b9d5a3e-8f3c-4b5e-9a39-0f1f2f3f4f5f';

const row = (id: number, overrides: object = {}) => ({
  id,
  conversationId,
  userId: 'user-123',
  kind: 'user' as const,
  body: `message ${id}`,
  clientId: null,
  createdAt: new Date(Date.UTC(2026, 11, 21, 12, 0, id)),
  ...overrides,
});

/** Rows as the query returns them: newest first. */
const newestFirst = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => row(from - i));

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

beforeEach(() => {
  useRls();
  useAdmin();
});

describe('listMessages', () => {
  it('returns the messages newest first, mapped to the API shape', async () => {
    useRls(
      [{ id: conversationId }],
      [],
      [row(7, { clientId }), row(6, { userId: null, kind: 'system' })],
    );

    expect(await listMessages(auth, conversationId)).toEqual({
      messages: [
        {
          id: 7,
          conversationId,
          senderId: 'user-123',
          kind: 'user',
          body: 'message 7',
          clientId,
          createdAt: '2026-12-21T12:00:07.000Z',
        },
        {
          id: 6,
          conversationId,
          senderId: null,
          kind: 'system',
          body: 'message 6',
          clientId: null,
          createdAt: '2026-12-21T12:00:06.000Z',
        },
      ],
      nextBefore: null,
    });
  });

  it('asks for the newest messages of this conversation, one more than a page', async () => {
    useRls([{ id: conversationId }], [], []);

    await listMessages(auth, conversationId);

    const where = toSqlText(rls.argsOf(2, 'where')?.[0]);
    expect(where).toBe('"messages"."conversation_id" = $1');
    expect(toSqlText(rls.argsOf(2, 'orderBy')?.[0])).toBe('"messages"."id" desc');
    expect(rls.argsOf(2, 'limit')).toEqual([MESSAGES_PAGE_SIZE + 1]);
  });

  it('only returns messages older than `before`', async () => {
    useRls([{ id: conversationId }], [], []);

    await listMessages(auth, conversationId, 120);

    expect(toSqlText(rls.argsOf(2, 'where')?.[0])).toBe(
      '("messages"."conversation_id" = $1 and "messages"."id" < $2)',
    );
  });

  it('points nextBefore at the oldest message when older ones exist', async () => {
    useRls([{ id: conversationId }], [], newestFirst(200, MESSAGES_PAGE_SIZE + 1));

    const page = await listMessages(auth, conversationId);

    expect(page.messages).toHaveLength(MESSAGES_PAGE_SIZE);
    expect(page.messages[0]!.id).toBe(200);
    expect(page.messages.at(-1)!.id).toBe(200 - MESSAGES_PAGE_SIZE + 1);
    expect(page.nextBefore).toBe(page.messages.at(-1)!.id);
  });

  it('has no nextBefore when the last page is exactly full', async () => {
    useRls([{ id: conversationId }], [], newestFirst(50, MESSAGES_PAGE_SIZE));

    const page = await listMessages(auth, conversationId);

    expect(page.messages).toHaveLength(MESSAGES_PAGE_SIZE);
    expect(page.nextBefore).toBeNull();
  });

  it('returns an empty page for a conversation with no messages', async () => {
    useRls([{ id: conversationId }], [], []);

    expect(await listMessages(auth, conversationId)).toEqual({ messages: [], nextBefore: null });
  });

  it('answers 404 when the conversation is not visible to the caller', async () => {
    useRls([]);

    const error = await listMessages(auth, conversationId).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AmityError);
    expect(error).toMatchObject({ status: 404, message: 'Conversation not found.' });
    // the messages are never queried for a conversation the caller can't see
    expect(rls.queries).toHaveLength(1);
  });
});

describe('sendMessage', () => {
  it('checks membership as the caller, then saves a user message as them', async () => {
    useRls([{ conversationId }], []);
    useAdmin([row(8, { body: 'hi', clientId })]);

    const result = await sendMessage(auth, conversationId, { body: 'hi', clientId });

    expect(toSqlText(rls.argsOf(0, 'where')?.[0])).toBe(
      '("conversation_members"."conversation_id" = $1 and "conversation_members"."user_id" = $2)',
    );
    expect(admin.argsOf(0, 'values')).toEqual([
      { conversationId, userId: 'user-123', kind: 'user', body: 'hi', clientId },
    ]);
    expect(result).toEqual({
      created: true,
      message: {
        id: 8,
        conversationId,
        senderId: 'user-123',
        kind: 'user',
        body: 'hi',
        clientId,
        createdAt: '2026-12-21T12:00:08.000Z',
      },
    });
  });

  it('starts a chat push for the saved message, without waiting on it', async () => {
    useRls([{ conversationId }], []);
    useAdmin([row(8, { body: 'hi', clientId })]);

    await sendMessage(auth, conversationId, { body: 'hi', clientId });

    expect(startChatPush).toHaveBeenCalledExactlyOnceWith({
      conversationId,
      senderId: 'user-123',
      body: 'hi',
    });
  });

  it('saves on conflict (user, clientId) do nothing, so a retry cannot duplicate', async () => {
    useRls([{ conversationId }], []);
    useAdmin([row(8, { clientId })]);

    await sendMessage(auth, conversationId, { body: 'hi', clientId });

    expect(admin.argsOf(0, 'onConflictDoNothing')).toEqual([
      { target: [messages.userId, messages.clientId] },
    ]);
  });

  it('returns the message already saved when the same clientId is sent again', async () => {
    useRls([{ conversationId }], []);
    useAdmin([], [row(8, { body: 'first try', clientId })]);

    const result = await sendMessage(auth, conversationId, { body: 'first try', clientId });

    expect(result.created).toBe(false);
    expect(result.message).toMatchObject({ id: 8, body: 'first try', clientId });
    // a retry pushes nothing new
    expect(startChatPush).not.toHaveBeenCalled();
    expect(toSqlText(admin.argsOf(1, 'where')?.[0])).toBe(
      '("messages"."user_id" = $1 and "messages"."client_id" = $2)',
    );
  });

  it('answers 409 when the clientId was already used for another conversation', async () => {
    useRls([{ conversationId }], []);
    useAdmin([], [row(8, { conversationId: 'other-conversation', clientId })]);

    const error = await sendMessage(auth, conversationId, { body: 'hi', clientId }).catch(
      (e: unknown) => e,
    );

    expect(error).toMatchObject({ status: 409 });
  });

  it('answers 404 and saves nothing when the caller is not a member', async () => {
    useRls([]);

    const error = await sendMessage(auth, conversationId, { body: 'hi', clientId }).catch(
      (e: unknown) => e,
    );

    expect(error).toMatchObject({ status: 404, message: 'Conversation not found.' });
    expect(admin.queries).toHaveLength(0);
  });
});

describe('a pod chat', () => {
  const NOW = new Date('2026-12-27T18:00:00Z');
  const podAccess = (overrides: object = {}) => ({
    status: 'active' as const,
    closesAt: new Date('2026-12-31T02:00:00Z'),
    introPostedAt: new Date('2026-12-26T04:00:00Z'),
    leftAt: null,
    ...overrides,
  });

  beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('looks up the caller’s own membership of the pod that owns the conversation', async () => {
    useRls([{ id: conversationId }], [podAccess()], []);

    await listMessages(auth, conversationId);

    expect(toSqlText(rls.argsOf(1, 'where')?.[0])).toBe('"pods"."conversation_id" = $1');
    expect(toSqlText(rls.argsOf(1, 'innerJoin')?.[1])).toBe(
      '("pod_members"."pod_id" = "pods"."id" and "pod_members"."user_id" = $1)',
    );
  });

  describe('listing', () => {
    it('lists messages for a member who posted their intro', async () => {
      useRls([{ id: conversationId }], [podAccess()], [row(7)]);

      const page = await listMessages(auth, conversationId);

      expect(page.messages.map((message) => message.id)).toEqual([7]);
    });

    it('answers 403 intro_required, and reads no messages, before the caller posts their intro', async () => {
      useRls([{ id: conversationId }], [podAccess({ introPostedAt: null })], [row(7)]);

      const error = await listMessages(auth, conversationId).catch((e: unknown) => e);

      expect(error).toMatchObject({ status: 403, code: 'intro_required' });
      expect(rls.queries).toHaveLength(2);
    });

    it('answers 404 for a member who left, even one who posted their intro', async () => {
      useRls([{ id: conversationId }], [podAccess({ leftAt: new Date('2026-12-27T01:00:00Z') })]);

      const error = await listMessages(auth, conversationId).catch((e: unknown) => e);

      expect(error).toMatchObject({ status: 404, message: 'Conversation not found.' });
      expect(rls.queries).toHaveLength(2);
    });

    it('stays readable once the pod has ended', async () => {
      useRls(
        [{ id: conversationId }],
        [podAccess({ status: 'closed', closesAt: new Date('2026-12-20T00:00:00Z') })],
        [row(7)],
      );

      const page = await listMessages(auth, conversationId);

      expect(page.messages).toHaveLength(1);
    });
  });

  describe('sending', () => {
    it('saves a message from a member who posted their intro', async () => {
      useRls([{ conversationId }], [podAccess()]);
      useAdmin([row(8, { clientId })]);

      const result = await sendMessage(auth, conversationId, { body: 'hi', clientId });

      expect(result.created).toBe(true);
    });

    it('answers 403 intro_required, and saves nothing, before the caller posts their intro', async () => {
      useRls([{ conversationId }], [podAccess({ introPostedAt: null })]);

      const error = await sendMessage(auth, conversationId, { body: 'hi', clientId }).catch(
        (e: unknown) => e,
      );

      expect(error).toMatchObject({ status: 403, code: 'intro_required' });
      expect(admin.queries).toHaveLength(0);
    });

    it('answers 404, and saves nothing, for a member who left', async () => {
      useRls([{ conversationId }], [podAccess({ leftAt: new Date('2026-12-27T01:00:00Z') })]);

      const error = await sendMessage(auth, conversationId, { body: 'hi', clientId }).catch(
        (e: unknown) => e,
      );

      expect(error).toMatchObject({ status: 404 });
      expect(admin.queries).toHaveLength(0);
    });

    it.each([
      ['closed', { status: 'closed' }],
      ['dissolved', { status: 'dissolved' }],
      [
        'past its close time but not yet marked closed',
        { closesAt: new Date('2026-12-27T17:59:59Z') },
      ],
      ['closing right now', { closesAt: NOW }],
    ])('answers 409 and saves nothing when the pod is %s', async (_name, overrides) => {
      useRls([{ conversationId }], [podAccess(overrides)]);

      const error = await sendMessage(auth, conversationId, { body: 'hi', clientId }).catch(
        (e: unknown) => e,
      );

      expect(error).toMatchObject({ status: 409, message: 'This pod has ended.' });
      expect(admin.queries).toHaveLength(0);
    });
  });
});
