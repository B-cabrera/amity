import { describe, expect, it, vi } from 'vitest';
import type { PushData } from '@amity/validation';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';
import { chunk, createSender, EXPO_CHUNK_SIZE, type ExpoMessage, type PostToExpo } from './send.ts';

const data: PushData = {
  kind: 'chat_message',
  podId: '6f1c2d3e-0000-4000-8000-000000000001',
  conversationId: '6f1c2d3e-0000-4000-8000-000000000002',
};
const push = (userIds: string[]) => ({ userIds, title: 'Sam', body: 'hi', data });
const tokenOf = (userId: string, n = 0) => `ExponentPushToken[${userId}-${n}]`;
const okTickets = (messages: ExpoMessage[]) => ({
  data: messages.map((_, i) => ({ status: 'ok', id: `ticket-${i}` })),
});

describe('chunk', () => {
  it('splits into pieces of at most the size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});

describe('createSender', () => {
  it('sends one message per device, w/ the push’s title, body, sound and data', async () => {
    const { db, queries } = fakeDb([
      [
        { userId: 'a', token: tokenOf('a', 0) },
        { userId: 'a', token: tokenOf('a', 1) },
        { userId: 'b', token: tokenOf('b') },
      ],
    ]);
    const post = vi.fn<PostToExpo>(async (messages) => okTickets(messages));

    await createSender({ db: db as never, post })([push(['a', 'b', 'no-token'])]);

    expect(post).toHaveBeenCalledOnce();
    expect(post.mock.calls[0][0]).toEqual([
      { to: tokenOf('a', 0), title: 'Sam', body: 'hi', sound: 'default', data },
      { to: tokenOf('a', 1), title: 'Sam', body: 'hi', sound: 'default', data },
      { to: tokenOf('b'), title: 'Sam', body: 'hi', sound: 'default', data },
    ]);
    // a token lookup, and no delete when every ticket is ok
    expect(queries.map((q) => q[0].method)).toEqual(['select']);
  });

  it('sends at most 100 messages per request', async () => {
    const users = Array.from({ length: 250 }, (_, i) => `u${i}`);
    const { db } = fakeDb([users.map((userId) => ({ userId, token: tokenOf(userId) }))]);
    const post = vi.fn<PostToExpo>(async (messages) => okTickets(messages));

    await createSender({ db: db as never, post })([push(users)]);

    expect(post.mock.calls.map(([messages]) => messages.length)).toEqual([
      EXPO_CHUNK_SIZE,
      EXPO_CHUNK_SIZE,
      50,
    ]);
    expect(post.mock.calls[2][0][49].to).toBe(tokenOf('u249'));
  });

  it('skips the network when no recipient has a device', async () => {
    const { db } = fakeDb([[]]);
    const post = vi.fn<PostToExpo>();
    await createSender({ db: db as never, post })([push(['a'])]);
    expect(post).not.toHaveBeenCalled();
  });

  it('does no lookup when a push has no recipients', async () => {
    const { db, queries } = fakeDb([]);
    const post = vi.fn<PostToExpo>();
    await createSender({ db: db as never, post })([push([])]);
    expect(queries).toHaveLength(0);
    expect(post).not.toHaveBeenCalled();
  });

  it('removes tokens Expo reports as DeviceNotRegistered, and only those', async () => {
    const { db, queries, argsOf } = fakeDb([
      [
        { userId: 'a', token: tokenOf('a') },
        { userId: 'b', token: tokenOf('b') },
        { userId: 'c', token: tokenOf('c') },
      ],
      [], // delete
    ]);
    const post = vi.fn<PostToExpo>(async () => ({
      data: [
        { status: 'ok', id: 't1' },
        { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        { status: 'error', message: 'too big', details: { error: 'MessageTooBig' } },
      ],
    }));

    await createSender({ db: db as never, post })([push(['a', 'b', 'c'])]);

    expect(queries.map((q) => q[0].method)).toEqual(['select', 'delete']);
    expect(toSqlText(argsOf(1, 'where')![0])).toBe('"push_tokens"."token" in ($1)');
  });

  it('never throws: network, response and database errors are swallowed', async () => {
    const tokens = [{ userId: 'a', token: tokenOf('a') }];
    const failing = vi.fn<PostToExpo>(async () => {
      throw new Error('network down');
    });
    await expect(
      createSender({ db: fakeDb([tokens]).db as never, post: failing })([push(['a'])]),
    ).resolves.toBeUndefined();
    expect(failing).toHaveBeenCalledOnce();

    const malformed = vi.fn<PostToExpo>(async () => ({ errors: [{ message: 'bad request' }] }));
    await expect(
      createSender({ db: fakeDb([tokens]).db as never, post: malformed })([push(['a'])]),
    ).resolves.toBeUndefined();

    const brokenDb = {
      select: () => {
        throw new Error('db down');
      },
    };
    await expect(
      createSender({ db: brokenDb as never, post: vi.fn<PostToExpo>() })([push(['a'])]),
    ).resolves.toBeUndefined();
  });

  it('keeps sending the next chunks after one fails', async () => {
    const users = Array.from({ length: 150 }, (_, i) => `u${i}`);
    const { db } = fakeDb([users.map((userId) => ({ userId, token: tokenOf(userId) }))]);
    const post = vi
      .fn<PostToExpo>()
      .mockRejectedValueOnce(new Error('503'))
      .mockImplementation(async (messages) => okTickets(messages));
    await createSender({ db: db as never, post })([push(users)]);
    expect(post).toHaveBeenCalledTimes(2);
  });
});
