import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/queryKeys';
import { prepareAvatar } from './prepareAvatar';
import { uploadAvatar, type UploadProgressHandler } from './uploadAvatar';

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
      return uploadAvatar(prepared.uri, onProgress);
    },
    onSuccess: (profile) => queryClient.setQueryData(queryKeys.me.profile, profile),
  });
}
