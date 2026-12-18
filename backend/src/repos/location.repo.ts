import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { StatusCodes } from 'http-status-codes';
import { ErrorCode, INTERESTS_MIN, type Location } from '@amity/validation';
import { admin } from '../db/index.ts';
import { userInterests, users, userTraits } from '../db/schema.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { AmityError } from '../util/AmityError.ts';
import { getProfile } from './user.repo.ts';

/** Every earlier step is done: this is what lets the location step complete the profile. */
const earlierStepsDone = () =>
  and(
    isNotNull(users.avatarPath),
    isNotNull(users.firstName),
    isNotNull(users.birthdate),
    isNotNull(users.gender),
    isNotNull(users.energy),
    sql`(select count(*) from ${userInterests} where ${userInterests.userId} = ${users.id}) >= ${INTERESTS_MIN}`,
    sql`exists (select 1 from ${userTraits} where ${userTraits.userId} = ${users.id})`,
  );

const locationColumns = (location: Location) =>
  location.kind === 'neighborhood'
    ? { neighborhood: location.neighborhood, waitlistCity: null }
    : { neighborhood: null, waitlistCity: location.city };

/**
 * Saves where the user lives, which completes the profile. Waitlist users finish too;
 * they just aren't entered into drops. The completion time is kept if the user changes location later.
 */
export async function saveLocation(auth: AuthLocals, location: Location) {
  const saved = await admin
    .update(users)
    .set({
      ...locationColumns(location),
      profileCompletedAt: sql`coalesce(${users.profileCompletedAt}, now())`,
    })
    .where(and(eq(users.id, auth.user.id), earlierStepsDone()))
    .returning({ id: users.id });

  if (saved.length === 0) {
    const [existing] = await admin
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, auth.user.id));

    if (!existing) throw new AmityError(StatusCodes.NOT_FOUND, 'User does not exist.');
    throw new AmityError(
      StatusCodes.BAD_REQUEST,
      'Finish the earlier steps first.',
      ErrorCode.OnboardingIncomplete,
    );
  }

  return getProfile(auth);
}
