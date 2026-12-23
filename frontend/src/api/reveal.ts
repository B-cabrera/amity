import {
  api,
  withPath,
  type HomeResponse,
  type LinkupAnswer,
  type Reveal,
} from '@amity/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { homeWithCheckin, withCheckinAnswer } from '@/features/reveal/revealView';
import { call } from './client';
import { queryKeys } from './queryKeys';

/** The caller's reveal for an ended pod. 404 until it's revealed, or if they have none. */
export const useRevealQuery = (podId: string, { enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: queryKeys.reveal(podId),
    queryFn: () => call(withPath(api.pods.getReveal, { podId })),
    enabled,
  });

/** Saves the check-in and writes the answer into the reveal and Home caches, so both move on. */
export function useSaveCheckin(podId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (answer: LinkupAnswer) =>
      call(withPath(api.pods.saveCheckin, { podId }), { answer }),
    onSuccess: ({ answer }) => {
      queryClient.setQueryData<Reveal>(queryKeys.reveal(podId), (reveal) =>
        reveal ? withCheckinAnswer(reveal, answer) : reveal,
      );
      queryClient.setQueryData<HomeResponse>(queryKeys.me.home, (home) =>
        homeWithCheckin(home, podId, answer),
      );
    },
  });
}
