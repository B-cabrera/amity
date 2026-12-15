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
      await uploadAvatar(prepared.uri, onProgress);
      return prepared;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me.profile }),
  });
}
