import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { Podmate } from '@amity/validation';
import { listConversations } from './conversations.repo.ts';
import { podmates } from './podmates.ts';
import { fakeDb, toSqlParams, toSqlText } from '../../test/fakeDb.ts';

const state = vi.hoisted(() => ({ rls: {} as object }));

vi.mock('../db/index.ts', () => ({
  admin: {},
  dbAs: () => ({ rls: (work: (tx: object) => unknown) => work(state.rls) }),
}));
vi.mock('../push/chat.ts');
vi.mock('./podmates.ts');

const auth = { user: { id: 'me' } as User, accessToken: 'token' };
const at = (hour: number) => new Date(Date.UTC(2026, 11, 25, hour));

const podmate = (id: string): Podmate => ({
  id,
  firstName: id,
  avatar: null,
  age: 27,
  bio: null,
  interests: [],
  traits: [],
});
const lastMessage = (conversationId: string, hour: number) => ({
  id: hour,
  conversationId,
  userId: 'ana',
  kind: 'user',
  body: 'hi',
  clientId: null,
  createdAt: at(hour),
});

let rls: ReturnType<typeof fakeDb>;
/** The first recorded chain is the last-message subquery, which is built but never awaited. */
const LIST = 1;
const MEMBERS = 2;
const useRls = (...results: unknown[][]) => {
  rls = fakeDb(results);
  state.rls = rls.db;
};

beforeEach(() => {
  vi.mocked(podmates).mockImplementation(async (_auth, ids) => ids.map(podmate));
});

describe('listConversations', () => {
  it('returns each chat with the other members and its last message', async () => {
    useRls(
      [
        { id: 'c1', kind: 'direct', createdAt: at(1), lastMessage: lastMessage('c1', 5) },
        { id: 'c2', kind: 'group', createdAt: at(1), lastMessage: null },
      ],
      [
        { conversationId: 'c1', userId: 'ana' },
        { conversationId: 'c2', userId: 'ana' },
        { conversationId: 'c2', userId: 'ben' },
      ],
    );

    expect(await listConversations(auth)).toEqual({
      conversations: [
        {
          id: 'c1',
          kind: 'direct',
          members: [podmate('ana')],
          lastMessage: {
            id: 5,
            conversationId: 'c1',
            senderId: 'ana',
            kind: 'user',
            body: 'hi',
            clientId: null,
            createdAt: at(5).toISOString(),
          },
          createdAt: at(1).toISOString(),
        },
        {
          id: 'c2',
          kind: 'group',
          members: [podmate('ana'), podmate('ben')],
          lastMessage: null,
          createdAt: at(1).toISOString(),
        },
      ],
    });
    // someone in two chats is looked up once
    expect(vi.mocked(podmates).mock.calls[0]![1]).toEqual(['ana', 'ben']);
  });

  it('puts the latest activity first, counting a new chat from when it opened', async () => {
    useRls(
      [
        { id: 'quiet', kind: 'direct', createdAt: at(1), lastMessage: null },
        { id: 'old', kind: 'direct', createdAt: at(1), lastMessage: lastMessage('old', 3) },
        { id: 'new', kind: 'direct', createdAt: at(6), lastMessage: null },
        { id: 'busy', kind: 'direct', createdAt: at(1), lastMessage: lastMessage('busy', 9) },
      ],
      ['quiet', 'old', 'new', 'busy'].map((conversationId) => ({ conversationId, userId: 'ana' })),
    );

    const { conversations } = await listConversations(auth);

    expect(conversations.map((c) => c.id)).toEqual(['busy', 'new', 'old', 'quiet']);
  });

  it('asks only for the caller’s direct and group chats, never pod chats', async () => {
    useRls([{ id: 'c1', kind: 'direct', createdAt: at(1), lastMessage: null }], []);

    await listConversations(auth);

    const where = rls.argsOf(LIST, 'where')![0];
    expect(toSqlText(where)).toBe(
      '("conversation_members"."user_id" = $1 and "conversations"."kind" in ($2, $3))',
    );
    expect(toSqlParams(where)).toEqual(['me', 'direct', 'group']);
    expect(toSqlParams(rls.argsOf(MEMBERS, 'where')![0])).toEqual(['c1', 'me']);
  });

  it('leaves out a chat with nobody else left in it', async () => {
    useRls([{ id: 'c1', kind: 'direct', createdAt: at(1), lastMessage: null }], []);

    expect(await listConversations(auth)).toEqual({ conversations: [] });
  });

  it('returns an empty list for someone with no connections, without looking up members', async () => {
    useRls([]);

    expect(await listConversations(auth)).toEqual({ conversations: [] });
    expect(rls.queries).toHaveLength(MEMBERS);
  });
});
