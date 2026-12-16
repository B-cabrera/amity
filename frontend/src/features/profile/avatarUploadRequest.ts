export const AVATAR_MIME_TYPE = 'image/jpeg';

/**
 * Same request supabase-js `uploadToSignedUrl` sends for a raw (non-Blob) body: the file bytes are
 * PUT to the signed URL, whose `token` query param authorizes the write, so no apikey is needed.
 * Every upload gets a fresh path, so it never overwrites.
 */
export function buildAvatarUploadRequest(signedUrl: string) {
  return {
    url: signedUrl,
    method: 'PUT',
    headers: {
      'content-type': AVATAR_MIME_TYPE,
      'cache-control': 'max-age=3600',
    },
  } as const;
}

const GENERIC_UPLOAD_ERROR = "Couldn't upload your photo. Please try again.";

/** Storage replies `{ statusCode, error, message }`; its messages aren't written for users. */
export function uploadErrorMessage(status: number, body: string): string {
  if (status === 413) return 'That photo is too large. Please choose a different one.';
  if (status === 415) return "That file type isn't supported. Please choose a photo.";

  const message = readStorageMessage(body).toLowerCase();
  if (message.includes('exceeded the maximum allowed size')) {
    return 'That photo is too large. Please choose a different one.';
  }
  if (message.includes('mime type'))
    return "That file type isn't supported. Please choose a photo.";
  if (message.includes('jwt') || message.includes('signature')) {
    return 'The upload link expired. Please try again.';
  }
  return GENERIC_UPLOAD_ERROR;
}

function readStorageMessage(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === 'object' && parsed !== null && 'message' in parsed) {
      return String(parsed.message);
    }
  } catch {
    // not JSON
  }
  return '';
}
