import { api, type CompleteProfileRequest } from '@amity/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from './ApiError';
import { call } from './client';
import { queryKeys } from './queryKeys';

export const useProfileQuery = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: queryKeys.me.profile,
    queryFn: () => call(api.me.getProfile),
    enabled,
  });

export function useCompleteProfileMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: CompleteProfileRequest) => call(api.me.completeProfile, body),
    // the root layout leaves onboarding as soon as the cached profile is complete
    onSuccess: (profile) => queryClient.setQueryData(queryKeys.me.profile, profile),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        return queryClient.invalidateQueries({ queryKey: queryKeys.me.profile });
      }
    },
  });
}
