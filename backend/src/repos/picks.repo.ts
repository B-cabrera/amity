import { and, eq, inArray } from 'drizzle-orm';
import { StatusCodes } from 'http-status-codes';
import type { ProfileResponse, SaveInterestsRequest, SaveTraitsRequest } from '@amity/validation';
import { admin } from '../db/index.ts';
import { interests, traits, userInterests, users, userTraits } from '../db/schema.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { AmityError } from '../util/AmityError.ts';
import { getProfile } from './user.repo.ts';

const unavailable = (noun: string) =>
  new AmityError(
    StatusCodes.BAD_REQUEST,
    `Some of those ${noun} aren't available. Please pick again.`,
  );

/** Replaces the caller's interests. Unknown or retired slugs reject the whole save. */
export async function saveInterests(
  auth: AuthLocals,
  { interests: slugs }: SaveInterestsRequest,
): Promise<ProfileResponse> {
  await admin.transaction(async (tx) => {
    const found = await tx
      .select({ id: interests.id })
      .from(interests)
      .where(and(inArray(interests.slug, slugs), eq(interests.active, true)));
    if (found.length !== slugs.length) throw unavailable('interests');

    await tx.delete(userInterests).where(eq(userInterests.userId, auth.user.id));
    await tx
      .insert(userInterests)
      .values(found.map(({ id }) => ({ userId: auth.user.id, interestId: id })));
  });

  return getProfile(auth);
}

/** Sets the caller's energy and replaces their style traits. Unknown slugs reject the whole save. */
export async function saveTraits(
  auth: AuthLocals,
  { energy, traits: slugs }: SaveTraitsRequest,
): Promise<ProfileResponse> {
  await admin.transaction(async (tx) => {
    const found = await tx
      .select({ id: traits.id })
      .from(traits)
      .where(inArray(traits.slug, slugs));
    if (found.length !== slugs.length) throw unavailable('traits');

    const updated = await tx
      .update(users)
      .set({ energy })
      .where(eq(users.id, auth.user.id))
      .returning({ id: users.id });
    if (updated.length === 0) throw new AmityError(StatusCodes.NOT_FOUND, 'User does not exist.');

    await tx.delete(userTraits).where(eq(userTraits.userId, auth.user.id));
    await tx
      .insert(userTraits)
      .values(found.map(({ id }) => ({ userId: auth.user.id, traitId: id })));
  });

  return getProfile(auth);
}
