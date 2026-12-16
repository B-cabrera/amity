import { randomUUID } from 'node:crypto';

export const MEDIA_BUCKET = 'amity-media';

export const SIGNED_URL_TTL_SECONDS = 60 * 60;

const AVATAR_FILE = /^avatar\/[0-9a-f-]{36}\.jpg$/;

/** Every upload gets a new path, so a path never points at two different photos. */
export const newAvatarPath = (userId: string) => `${userId}/avatar/${randomUUID()}.jpg`;

export const isOwnAvatarPath = (userId: string, path: string) =>
  path.startsWith(`${userId}/`) && AVATAR_FILE.test(path.slice(userId.length + 1));
