import { api, withPath, type Message } from '@amity/validation';
import { useInfiniteQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { newClientId } from '@/features/chat/clientId';
import {
  addPending,
  mergeMessage,
  mergeNewestPage,
  setStatus,
  type ChatMessage,
  type ChatPage,
  type MessagesCache,
} from '@/features/chat/messageCache';
import { call } from './client';
import { queryKeys } from './queryKeys';

const fetchPage = (conversationId: string, before?: number) =>
  call(withPath(api.conversations.listMessages, { conversationId }, { before }));

/** Pages of messages, newest first; `fetchNextPage` loads older ones. */
export const useMessagesQuery = (conversationId: string) =>
  useInfiniteQuery<
    ChatPage,
    Error,
    MessagesCache,
    ReturnType<typeof queryKeys.messages>,
    number | undefined
  >({
    queryKey: queryKeys.messages(conversationId),
    queryFn: ({ pageParam }) => fetchPage(conversationId, pageParam),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.nextBefore ?? undefined,
    // the live feed keeps the cache current; refetching every page would reorder nothing
    staleTime: Infinity,
  });

function updateCache(
  queryClient: QueryClient,
  conversationId: string,
  update: (cache: MessagesCache | undefined) => MessagesCache | undefined,
) {
  queryClient.setQueryData<MessagesCache>(queryKeys.messages(conversationId), update);
}

export function addMessageToCache(
  queryClient: QueryClient,
  conversationId: string,
  message: Message,
) {
  updateCache(queryClient, conversationId, (cache) => mergeMessage(cache, message));
}

/** Fetches the newest page and folds it in, to catch up on anything missed while disconnected. */
export async function catchUpMessages(queryClient: QueryClient, conversationId: string) {
  const key = queryKeys.messages(conversationId);
  if (!queryClient.getQueryData(key)) return;
  const page = await fetchPage(conversationId);
  updateCache(queryClient, conversationId, (cache) => mergeNewestPage(cache, page));
}

/**
 * Optimistic sends: the message shows as sending right away and becomes the saved one when the
 * server answers. A failed send stays in the list; `retry` resends it with the same clientId, which
 * the server treats as the same message.
 */
// negative ids never collide with saved ones; rows are keyed by clientId anyway
let lastPendingId = 0;

export function useSendMessage(conversationId: string, senderId: string | undefined) {
  const queryClient = useQueryClient();

  const post = useCallback(
    async (message: ChatMessage) => {
      const clientId = message.clientId!;
      updateCache(queryClient, conversationId, (cache) => setStatus(cache, clientId, 'sending'));
      try {
        const saved = await call(withPath(api.conversations.sendMessage, { conversationId }), {
          body: message.body,
          clientId,
        });
        addMessageToCache(queryClient, conversationId, saved);
      } catch {
        updateCache(queryClient, conversationId, (cache) => setStatus(cache, clientId, 'failed'));
      }
    },
    [queryClient, conversationId],
  );

  const send = useCallback(
    (text: string) => {
      const message: ChatMessage = {
        id: --lastPendingId,
        conversationId,
        senderId: senderId ?? null,
        kind: 'user',
        body: text.trim(),
        clientId: newClientId(),
        createdAt: new Date().toISOString(),
        status: 'sending',
      };
      updateCache(queryClient, conversationId, (cache) => addPending(cache, message));
      void post(message);
    },
    [queryClient, conversationId, senderId, post],
  );

  return { send, retry: post };
}
