import { api } from '@amity/validation';
import { File } from 'expo-file-system';
import { call } from '@/api/client';
import { ApiError, NETWORK_ERROR_STATUS } from '@/api/ApiError';
import { sampleData } from '@/sampleData/enabled';
import { buildAvatarUploadRequest, uploadErrorMessage } from './avatarUploadRequest';

/** A fraction from 0 to 1. */
export type UploadProgressHandler = (fraction: number) => void;

/**
 * Uploads a prepared JPEG straight to storage through a short-lived signed URL, then makes it the
 * profile photo. Resolves to the updated profile.
 */
export async function uploadAvatar(fileUri: string, onProgress?: UploadProgressHandler) {
  // the photo stays on the phone
  if (sampleData) return call(api.me.setAvatar, { path: fileUri });

  const { path, signedUrl } = await call(api.me.getAvatarUploadUrl);
  const { url, method, headers } = buildAvatarUploadRequest(signedUrl);

  let result;
  try {
    result = await new File(fileUri).upload(url, {
      httpMethod: method,
      headers,
      // a background session outlives the JS promise, which would leave the UI waiting forever
      sessionType: 'foreground',
      onProgress: ({ bytesSent, totalBytes }) => {
        if (totalBytes > 0) onProgress?.(bytesSent / totalBytes);
      },
    });
  } catch {
    throw new ApiError(NETWORK_ERROR_STATUS, "Can't reach the server. Check your connection.");
  }

  if (result.status < 200 || result.status >= 300) {
    throw new ApiError(result.status, uploadErrorMessage(result.status, result.body));
  }

  return call(api.me.setAvatar, { path });
}
