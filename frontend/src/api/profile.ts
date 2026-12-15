import { api, type CompleteProfileRequest } from '@amity/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { prepareAvatar } from '@/features/profile/prepareAvatar';
import { uploadAvatar, type UploadProgressHandler } from '@/features/profile/uploadAvatar';
import { ApiError } from './ApiError';
import { call } from './client';
import { queryKeys } from './queryKeys';

export const useProfileQuery = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: queryKeys.me.profile,
    queryFn: () => call(api.me.getProfile),
    enabled,
  });

type AvatarSourceImage = { uri: string; width: number; height: number };

export function useUploadAvatarMutation({
  onProgress,
}: { onProgress?: UploadProgressHandler } = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (image: AvatarSourceImage) => {
      const prepared = await prepareAvatar(image).catch(() => {
        throw new Error("Couldn't read that photo. Please choose a different one.");
      });
      await uploadAvatar(prepared.uri, onProgress);
      return prepared;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me.profile }),
  });
}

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
