import { describe, expect, it } from 'vitest';
import {
  addPending,
  flattenMessages,
  mergeMessage,
  mergeNewestPage,
  messageKey,
  setStatus,
  type ChatMessage,
  type MessagesCache,
} from './messageCache';

const msg = (id: number, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  conversationId: 'c1',
  senderId: 'u1',
  kind: 'user',
  body: `message ${id}`,
  clientId: null,
  createdAt: new Date(Date.UTC(2026, 11, 21, 12, 0, id)).toISOString(),
  ...extra,
});

const pending = (clientId: string, status: ChatMessage['status'] = 'sending') =>
  msg(-1, { clientId, status, body: `pending ${clientId}` });

const cacheOf = (...pages: { messages: ChatMessage[]; nextBefore: number | null }[]) =>
  ({ pages, pageParams: pages.map((_, i) => (i === 0 ? undefined : i)) }) as MessagesCache;

const ids = (cache: MessagesCache | undefined) =>
  flattenMessages(cache).map((m) => (m.status ? `${m.clientId}:${m.status}` : m.id));

describe('messageKey', () => {
  it('keys by clientId so the saved copy keeps the optimistic row', () => {
    expect(messageKey(pending('a'))).toBe(messageKey(msg(9, { clientId: 'a' })));
    expect(messageKey(msg(9))).toBe('m:9');
  });
});

describe('addPending + setStatus', () => {
  it('puts a pending message at the newest end and updates its status', () => {
    const cache = addPending(
      cacheOf({ messages: [msg(2), msg(1)], nextBefore: null }),
      pending('a'),
    );
    expect(ids(cache)).toEqual(['a:sending', 2, 1]);
    expect(ids(setStatus(cache, 'a', 'failed'))).toEqual(['a:failed', 2, 1]);
  });

  it('leaves an unloaded cache alone', () => {
    expect(addPending(undefined, pending('a'))).toBeUndefined();
  });
});

describe('mergeMessage', () => {
  it('inserts a new message by id behind pending sends', () => {
    const cache = cacheOf({ messages: [pending('a'), msg(5), msg(3)], nextBefore: 3 });
    expect(ids(mergeMessage(cache, msg(6)))).toEqual(['a:sending', 6, 5, 3]);
    expect(ids(mergeMessage(cache, msg(4)))).toEqual(['a:sending', 5, 4, 3]);
  });

  it('replaces the optimistic copy by clientId in place', () => {
    const cache = cacheOf({ messages: [pending('a'), pending('b'), msg(5)], nextBefore: null });
    const merged = mergeMessage(cache, msg(7, { clientId: 'a' }));
    expect(ids(merged)).toEqual([7, 'b:sending', 5]);
    expect(flattenMessages(merged)[0]).not.toHaveProperty('status');
  });

  it('ignores a duplicate by id (live copy after the send response)', () => {
    const cache = cacheOf({ messages: [msg(7, { clientId: 'a' }), msg(5)], nextBefore: null });
    expect(ids(mergeMessage(cache, msg(7, { clientId: 'a' })))).toEqual([7, 5]);
  });

  it('keeps one copy when the saved message matches both a pending and a saved row', () => {
    const cache = cacheOf({
      messages: [pending('a'), msg(7, { clientId: 'a' })],
      nextBefore: null,
    });
    expect(ids(mergeMessage(cache, msg(7, { clientId: 'a' })))).toEqual([7]);
  });

  it('drops a message older than the first page when older pages are loaded', () => {
    const cache = cacheOf(
      { messages: [msg(9), msg(8)], nextBefore: 8 },
      { messages: [msg(3)], nextBefore: null },
    );
    expect(mergeMessage(cache, msg(5))).toBe(cache);
  });

  it('appends to the only page when it is older than everything', () => {
    const cache = cacheOf({ messages: [msg(9)], nextBefore: null });
    expect(ids(mergeMessage(cache, msg(2)))).toEqual([9, 2]);
  });
});

describe('mergeNewestPage', () => {
  it('fills in messages missed while disconnected', () => {
    const cache = cacheOf({ messages: [pending('a'), msg(5), msg(4)], nextBefore: 4 });
    const merged = mergeNewestPage(cache, {
      messages: [msg(8), msg(7, { clientId: 'a' }), msg(5)],
      nextBefore: 5,
    });
    expect(ids(merged)).toEqual([8, 7, 5, 4]);
  });

  it('restarts from the newest page when there may be a gap, keeping pending sends', () => {
    const cache = cacheOf(
      { messages: [pending('a'), pending('b', 'failed'), msg(5)], nextBefore: 5 },
      { messages: [msg(4)], nextBefore: null },
    );
    const merged = mergeNewestPage(cache, {
      messages: [msg(90, { clientId: 'b' }), msg(80)],
      nextBefore: 80,
    });
    expect(ids(merged)).toEqual(['a:sending', 90, 80]);
    expect(merged?.pageParams).toEqual([undefined]);
  });
});
