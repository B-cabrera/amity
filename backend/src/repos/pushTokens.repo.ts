import { and, eq, inArray } from 'drizzle-orm';
import type { RegisterPushTokenBody, RemovePushTokenBody } from '@amity/validation';
import { admin, type Transaction } from '../db/index.ts';
import { pushTokens } from '../db/schema.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';

type Db = typeof admin | Transaction;

/**
 * Saves this device's token for the caller. A device that signed in to another account before
 * hands its token over, so pushes follow whoever is signed in on it now.
 */
export async function registerPushToken(
  auth: AuthLocals,
  { token, platform }: RegisterPushTokenBody,
  now = new Date(),
): Promise<void> {
  const userId = auth.user.id;
  await admin
    .insert(pushTokens)
    .values({ token, userId, platform, updatedAt: now })
    .onConflictDoUpdate({ target: pushTokens.token, set: { userId, platform, updatedAt: now } });
}

/** Removes this device's token, only if it's the caller's. */
export async function removePushToken(
  auth: AuthLocals,
  { token }: RemovePushTokenBody,
): Promise<void> {
  await admin
    .delete(pushTokens)
    .where(and(eq(pushTokens.token, token), eq(pushTokens.userId, auth.user.id)));
}

/** Every device token of these users, for sending. */
export async function tokensFor(db: Db, userIds: string[]) {
  if (userIds.length === 0) return [];
  return db
    .select({ userId: pushTokens.userId, token: pushTokens.token })
    .from(pushTokens)
    .where(inArray(pushTokens.userId, userIds));
}

/** Drops tokens Expo reports as no longer registered (the app was deleted or permission revoked). */
export async function removeTokens(db: Db, tokens: string[]) {
  if (tokens.length === 0) return;
  await db.delete(pushTokens).where(inArray(pushTokens.token, tokens));
}
