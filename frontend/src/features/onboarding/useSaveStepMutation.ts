import { ErrorCode, type BodyOf, type Endpoint, type ProfileResponse } from '@amity/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { ApiError } from '@/api/ApiError';
import { call } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { markJustOnboarded } from '@/features/push/postOnboarding';
import { resumeRoute } from './steps';

/**
 * Saves one onboarding step, then goes to the step the server says is next.
 * The last step needs no navigation: once the profile is complete the root layout leaves onboarding.
 */
export function useSaveStepMutation<E extends Endpoint<ProfileResponse>>(endpoint: E) {
  const queryClient = useQueryClient();
  const save = call as (endpoint: E, body: BodyOf<E>) => Promise<ProfileResponse>;

  return useMutation({
    mutationFn: (body: BodyOf<E>) => save(endpoint, body),
    onSuccess: (profile) => {
      const before = queryClient.getQueryData<ProfileResponse>(queryKeys.me.profile);
      // Home asks about notifications first; set before the root layout leaves onboarding
      if (profile.profileComplete && !before?.profileComplete) markJustOnboarded();
      queryClient.setQueryData(queryKeys.me.profile, profile);
      if (profile.onboardingStep) router.push(resumeRoute(profile.onboardingStep));
    },
    onError: async (error) => {
      if (!(error instanceof ApiError) || error.code !== ErrorCode.OnboardingIncomplete) return;

      await queryClient.invalidateQueries({ queryKey: queryKeys.me.profile });
      const profile = queryClient.getQueryData<ProfileResponse>(queryKeys.me.profile);
      router.replace(resumeRoute(profile?.onboardingStep ?? null));
    },
  });
}
