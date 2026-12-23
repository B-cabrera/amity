import type { Message, MessagesPage } from '@amity/validation';
import type { InfiniteData } from '@tanstack/react-query';

/** `sending` and `failed` are optimistic messages the server hasn't confirmed yet. */
export type SendStatus = 'sending' | 'failed';
export type ChatMessage = Message & { status?: SendStatus };
export type ChatPage = Omit<MessagesPage, 'messages'> & { messages: ChatMessage[] };
export type MessagesCache = InfiniteData<ChatPage, number | undefined>;

/** Stable across the optimistic copy being replaced by the saved one, so the row doesn't remount. */
export const messageKey = (message: Message) =>
  message.clientId ? `c:${message.clientId}` : `m:${message.id}`;

const isPending = (message: ChatMessage) => message.status !== undefined;

const sameMessage = (a: Message, b: Message) =>
  a.id === b.id || (a.clientId !== null && a.clientId === b.clientId);

function mapMessages(cache: MessagesCache, map: (messages: ChatMessage[]) => ChatMessage[]) {
  return {
    ...cache,
    pages: cache.pages.map((page) => ({ ...page, messages: map(page.messages) })),
  };
}

/** Puts an optimistic message at the newest end. */
export function addPending(cache: MessagesCache | undefined, message: ChatMessage) {
  if (!cache?.pages.length) return cache;
  const [first, ...rest] = cache.pages;
  return { ...cache, pages: [{ ...first, messages: [message, ...first.messages] }, ...rest] };
}

export function setStatus(
  cache: MessagesCache | undefined,
  clientId: string,
  status: SendStatus,
): MessagesCache | undefined {
  if (!cache) return cache;
  return mapMessages(cache, (messages) =>
    messages.map((m) => (m.clientId === clientId && isPending(m) ? { ...m, status } : m)),
  );
}

/**
 * Adds a saved message (from the send response or the live feed). A copy already cached by id or
 * clientId is replaced in place; otherwise it goes into the newest page by id, behind any pending sends.
 */
export function mergeMessage(
  cache: MessagesCache | undefined,
  message: Message,
): MessagesCache | undefined {
  if (!cache?.pages.length) return cache;
  const saved: ChatMessage = { ...message };
  delete saved.status;

  const found = cache.pages.some((page) => page.messages.some((m) => sameMessage(m, message)));
  if (found) {
    let replaced = false;
    return mapMessages(cache, (messages) =>
      messages.flatMap((m) => {
        if (!sameMessage(m, message)) return [m];
        // a pending copy and a saved copy may both be cached; keep one
        if (replaced) return [];
        replaced = true;
        return [saved];
      }),
    );
  }

  const [first, ...rest] = cache.pages;
  const messages = [...first.messages];
  let at = messages.findIndex((m) => !isPending(m) && m.id < message.id);
  if (at === -1) {
    // older than everything in the first page: only belongs here when no older page is loaded
    if (rest.length > 0 && messages.some((m) => !isPending(m))) return cache;
    at = messages.length;
  }
  messages.splice(at, 0, saved);
  return { ...cache, pages: [{ ...first, messages }, ...rest] };
}

/**
 * Folds a freshly fetched newest page into the cache, e.g. after reconnecting. When it doesn't reach
 * the cached messages there may be a gap, so the cache restarts from this page (keeping pending sends).
 */
export function mergeNewestPage(
  cache: MessagesCache | undefined,
  page: MessagesPage,
): MessagesCache | undefined {
  if (!cache?.pages.length) return cache;
  const cachedIds = new Set(cache.pages.flatMap((p) => p.messages.map((m) => m.id)));
  const overlaps = page.nextBefore === null || page.messages.some((m) => cachedIds.has(m.id));

  if (!overlaps) {
    const pending = cache.pages[0].messages.filter(
      (p) => isPending(p) && !page.messages.some((m) => sameMessage(m, p)),
    );
    return {
      pages: [{ ...page, messages: [...pending, ...page.messages] }],
      pageParams: [undefined],
    };
  }

  // oldest first, so each lands in front of the one before it
  return [...page.messages]
    .reverse()
    .reduce<MessagesCache | undefined>((next, message) => mergeMessage(next, message), cache);
}

/** All cached messages, newest first. */
export const flattenMessages = (cache: MessagesCache | undefined) =>
  cache?.pages.flatMap((page) => page.messages) ?? [];
