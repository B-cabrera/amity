import type { RealtimeChannel } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { addMessageToCache, catchUpMessages } from '@/api/messages';
import { queryKeys } from '@/api/queryKeys';
import { authorizeRealtime, supabase } from '@/lib/supabase';
import { sampleData } from '@/sampleData/enabled';
import { rowToMessage, type MessageRow } from './realtimeRow';

// sample podmates reply without a live feed, so ask
const SAMPLE_POLL_MS = 2_000;

const RESUBSCRIBE_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

// a fresh topic per subscribe, so a channel still being removed is never handed back
let topicCount = 0;

/**
 * Streams new messages in this conversation into the messages cache, and refreshes home when one
 * is an intro or a system note. Every (re)subscribe and every return to the foreground fetches the
 * newest page too, so nothing sent in between is missed.
 * Start it once the first page has loaded, so the cache exists and the stored token is fresh.
 */
export function useLiveMessages(conversationId: string, enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    const catchUp = () => void catchUpMessages(queryClient, conversationId).catch(() => undefined);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') catchUp();
    });

    const client = supabase;
    if (!client) {
      // no live feed to catch up on subscribe, so catch up whenever the screen opens; the cached
      // messages may be from an earlier visit
      catchUp();
      const poll = sampleData ? setInterval(catchUp, SAMPLE_POLL_MS) : undefined;
      return () => {
        clearInterval(poll);
        appState.remove();
      };
    }

    let disposed = false;
    let channel: RealtimeChannel | null = null;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const subscribe = () => {
      const current = client
        .channel(`messages:${conversationId}:${++topicCount}`)
        .on<MessageRow>(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            const message = rowToMessage(payload.new);
            if (message?.conversationId === conversationId) {
              addMessageToCache(queryClient, conversationId, message);
              // intros (who can be picked) and system notes (the pod ending) change the home query
              if (message.kind === 'intro' || message.kind === 'system') {
                void queryClient.invalidateQueries({ queryKey: queryKeys.me.home });
              }
            }
          },
        )
        .subscribe((status) => {
          if (disposed || channel !== current) return;
          if (status === 'SUBSCRIBED') {
            attempt = 0;
            catchUp();
          } else if (status === 'CLOSED') {
            // the server closes the channel when the token expires, and that isn't retried for us
            resubscribe();
          }
          // CHANNEL_ERROR and TIMED_OUT are rejoined by realtime-js; SUBSCRIBED then catches up
        });
      channel = current;
    };

    // the channel must join with the user's token, or Realtime treats it as anonymous
    const start = async () => {
      await authorizeRealtime(client).catch(() => undefined);
      if (!disposed) subscribe();
    };

    const resubscribe = () => {
      const stale = channel;
      channel = null;
      if (stale) void client.removeChannel(stale);
      const delay = RESUBSCRIBE_DELAYS_MS[Math.min(attempt, RESUBSCRIBE_DELAYS_MS.length - 1)];
      attempt += 1;
      retryTimer = setTimeout(async () => {
        // an API call refreshes an expired session, and the new token reaches Realtime
        await catchUpMessages(queryClient, conversationId).catch(() => undefined);
        if (!disposed) await start();
      }, delay);
    };

    void start();

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      appState.remove();
      if (channel) void client.removeChannel(channel);
    };
  }, [queryClient, conversationId, enabled]);
}
