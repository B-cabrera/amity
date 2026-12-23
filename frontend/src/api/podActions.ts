import { api, withPath, type HomeResponse, type Pod } from '@amity/validation';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { newClientId } from '@/features/chat/clientId';
import { nextIntroAttempt, sameIds, updatePod, type IntroAttempt } from '@/features/chat/pod';
import { ApiError } from './ApiError';
import { call } from './client';
import { queryKeys } from './queryKeys';

function setPod(queryClient: QueryClient, podId: string, update: (pod: Pod) => Pod) {
  queryClient.setQueryData<HomeResponse>(queryKeys.me.home, (home) =>
    updatePod(home, podId, update),
  );
}

const podFromCache = (queryClient: QueryClient, podId: string) => {
  const pod = queryClient.getQueryData<HomeResponse>(queryKeys.me.home)?.pod;
  return pod?.id === podId ? pod : undefined;
};

/**
 * Posts the caller's intro, which unlocks the chat. Retrying the same text reuses its clientId, so
 * a post that reached the server but whose answer was lost isn't saved twice. A 409 means an intro
 * is already saved (an earlier attempt landed), so it unlocks the chat too.
 */
export function usePostIntro(podId: string, conversationId: string) {
  const queryClient = useQueryClient();
  const attempt = useRef<IntroAttempt | null>(null);

  const unlock = useCallback(() => {
    attempt.current = null;
    setPod(queryClient, podId, (pod) => ({ ...pod, introPosted: true }));
    void queryClient.invalidateQueries({ queryKey: queryKeys.me.home });
    void queryClient.invalidateQueries({ queryKey: queryKeys.messages(conversationId) });
  }, [queryClient, podId, conversationId]);

  const mutation = useMutation({
    mutationFn: async (intro: IntroAttempt) => {
      try {
        await call(withPath(api.pods.postIntro, { podId }), intro);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) return;
        throw error;
      }
    },
    onSuccess: unlock,
  });

  const { mutate } = mutation;
  const post = useCallback(
    (text: string) => {
      attempt.current = nextIntroAttempt(attempt.current, text, newClientId);
      mutate(attempt.current);
    },
    [mutate],
  );

  return { post, isPending: mutation.isPending, error: mutation.error };
}

/** Leaves the pod quietly. The caller's picks are dropped and nobody can pick them. */
export function useLeavePod(podId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => call(withPath(api.pods.leave, { podId })),
    onSuccess: () => {
      queryClient.setQueryData<HomeResponse>(queryKeys.me.home, (home) =>
        home?.pod?.id === podId ? { ...home, pod: null } : home,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.me.home });
    },
  });
}

/**
 * Saves the caller's picks. The home cache changes right away; a failed save puts the previous
 * picks back unless a newer change has replaced them since. Each save sends the whole list, so the
 * last one wins.
 */
export function useSavePicks(podId: string) {
  const queryClient = useQueryClient();
  const mutationKey = ['pods', podId, 'picks'];
  const setPicks = (picks: string[]) => setPod(queryClient, podId, (pod) => ({ ...pod, picks }));
  const isLatest = (userIds: string[]) =>
    sameIds(podFromCache(queryClient, podId)?.picks ?? [], userIds);

  return useMutation({
    mutationKey,
    mutationFn: (userIds: string[]) => call(withPath(api.pods.savePicks, { podId }), { userIds }),
    onMutate: async (userIds) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.me.home });
      const previous = podFromCache(queryClient, podId)?.picks ?? [];
      setPicks(userIds);
      return { previous };
    },
    onError: (_error, userIds, context) => {
      if (context && isLatest(userIds)) setPicks(context.previous);
    },
    onSuccess: (saved, userIds) => {
      if (isLatest(userIds)) setPicks(saved.userIds);
    },
    onSettled: () => {
      // this one still counts as mutating here; refetch once the last save is done
      if (queryClient.isMutating({ mutationKey }) <= 1) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.me.home });
      }
    },
  });
}
