import type { Avatar } from '@amity/validation';
import { createUserClient } from '../db/supabase.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { MEDIA_BUCKET, SIGNED_URL_TTL_SECONDS } from './storage.ts';

/** A short-lived signed URL for a stored photo, signed as the caller; the path doubles as the cache key. */
export async function signAvatar(auth: AuthLocals, path: string): Promise<Avatar> {
  const { data, error } = await createUserClient(auth.accessToken)
    .storage.from(MEDIA_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

  if (error) throw new Error(`Could not sign avatar URL: ${error.message}`);

  return { url: data.signedUrl, cacheKey: path };
}
