import { and, eq, isNull, or } from 'drizzle-orm';
import { StatusCodes } from 'http-status-codes';
import type { SaveAboutRequest } from '@amity/validation';
import { admin } from '../db/index.ts';
import { users } from '../db/schema.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { AmityError } from '../util/AmityError.ts';
import { getProfile } from './user.repo.ts';

export async function saveAbout(auth: AuthLocals, values: SaveAboutRequest) {
  // one conditional update, so a birthday can't be changed by racing two requests
  const saved = await admin
    .update(users)
    .set({
      firstName: values.firstName,
      birthdate: values.birthdate,
      gender: values.gender,
      genderSelfDescribed: values.genderSelfDescribed || null,
      bio: values.bio || null,
    })
    .where(
      and(
        eq(users.id, auth.user.id),
        or(isNull(users.birthdate), eq(users.birthdate, values.birthdate)),
      ),
    )
    .returning({ id: users.id });

  if (saved.length === 0) {
    const [existing] = await admin
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, auth.user.id));

    if (!existing) throw new AmityError(StatusCodes.NOT_FOUND, 'User does not exist.');
    throw new AmityError(StatusCodes.CONFLICT, "Your birthday can't be changed.");
  }

  return getProfile(auth);
}
