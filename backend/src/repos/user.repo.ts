import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { StatusCodes } from 'http-status-codes';
import {
  ErrorCode,
  type CompleteProfileRequest,
  type EditProfileRequest,
  type ProfileResponse,
  type SetAvatarRequest,
  type UploadUrlResponse,
} from '@amity/validation';
import { admin, dbAs } from '../db/index.ts';
import { interests, traits, userInterests, users, userTraits } from '../db/schema.ts';
import { createUserClient } from '../db/supabase.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { AmityError } from '../util/AmityError.ts';
import { onboardingStepFor } from './onboarding.ts';
import { getLogger } from '../logger.ts';
import {
  isOwnAvatarPath,
  MEDIA_BUCKET,
  newAvatarPath,
  SIGNED_URL_TTL_SECONDS,
} from '../util/storage.ts';

const LOGGER = getLogger('user.repo.ts');

const NO_USER = () => new AmityError(StatusCodes.NOT_FOUND, 'User does not exist.');

export async function getProfile(auth: AuthLocals): Promise<ProfileResponse> {
  const { row, interestSlugs, traitSlugs } = await dbAs(auth).rls(async (tx) => {
    const [row] = await tx
      .select({
        id: users.id,
        firstName: users.firstName,
        bio: users.bio,
        avatarPath: users.avatarPath,
        birthdate: users.birthdate,
        gender: users.gender,
        genderSelfDescribed: users.genderSelfDescribed,
        energy: users.energy,
        neighborhood: users.neighborhood,
        waitlistCity: users.waitlistCity,
        profileCompletedAt: users.profileCompletedAt,
      })
      .from(users)
      .where(eq(users.id, auth.user.id));
    if (!row) throw NO_USER();

    const interestSlugs = await tx
      .select({ slug: interests.slug })
      .from(userInterests)
      .innerJoin(interests, eq(interests.id, userInterests.interestId))
      .where(eq(userInterests.userId, auth.user.id))
      .orderBy(interests.slug);
    const traitSlugs = await tx
      .select({ slug: traits.slug })
      .from(userTraits)
      .innerJoin(traits, eq(traits.id, userTraits.traitId))
      .where(eq(userTraits.userId, auth.user.id))
      .orderBy(traits.slug);

    return { row, interestSlugs, traitSlugs };
  });

  return {
    id: row.id,
    firstName: row.firstName,
    bio: row.bio,
    avatar: row.avatarPath
      ? { url: await signAvatarUrl(auth, row.avatarPath), cacheKey: row.avatarPath }
      : null,
    birthdate: row.birthdate,
    gender: row.gender,
    genderSelfDescribed: row.genderSelfDescribed,
    interests: interestSlugs.map((i) => i.slug),
    energy: row.energy,
    traits: traitSlugs.map((t) => t.slug),
    location: locationOf(row),
    onboardingStep: onboardingStepFor({
      ...row,
      interestCount: interestSlugs.length,
      traitCount: traitSlugs.length,
    }),
    profileComplete: row.profileCompletedAt !== null,
  };
}

function locationOf(row: { neighborhood: string | null; waitlistCity: string | null }) {
  if (row.neighborhood) return { kind: 'neighborhood' as const, neighborhood: row.neighborhood };
  if (row.waitlistCity) return { kind: 'waitlist' as const, city: row.waitlistCity };
  return null;
}

export async function completeProfile(auth: AuthLocals, values: CompleteProfileRequest) {
  const completed = await admin
    .update(users)
    .set({ firstName: values.firstName, bio: values.bio || null, profileCompletedAt: new Date() })
    .where(
      and(
        eq(users.id, auth.user.id),
        isNull(users.profileCompletedAt),
        isNotNull(users.avatarPath),
      ),
    )
    .returning({ id: users.id });

  if (completed.length === 0) {
    const [existing] = await admin
      .select({ profileCompletedAt: users.profileCompletedAt })
      .from(users)
      .where(eq(users.id, auth.user.id));

    if (!existing) throw NO_USER();
    if (existing.profileCompletedAt) {
      throw new AmityError(StatusCodes.CONFLICT, 'Profile has already been completed.');
    }
    throw new AmityError(
      StatusCodes.BAD_REQUEST,
      'Add a profile photo first.',
      ErrorCode.AvatarRequired,
    );
  }

  return getProfile(auth);
}

export async function editProfile(auth: AuthLocals, values: EditProfileRequest) {
  const updated = await admin
    .update(users)
    .set({
      firstName: values.firstName,
      bio: values.bio === undefined ? undefined : values.bio || null,
    })
    .where(eq(users.id, auth.user.id))
    .returning({ id: users.id });

  if (updated.length === 0) throw NO_USER();

  return getProfile(auth);
}

export async function getAvatarUploadUrl(auth: AuthLocals): Promise<UploadUrlResponse> {
  const { data, error } = await createUserClient(auth.accessToken)
    .storage.from(MEDIA_BUCKET)
    .createSignedUploadUrl(newAvatarPath(auth.user.id));

  if (error) throw new Error(`Could not create avatar upload URL: ${error.message}`);

  return data;
}

export async function setAvatar(auth: AuthLocals, { path }: SetAvatarRequest) {
  if (!isOwnAvatarPath(auth.user.id, path)) {
    throw new AmityError(
      StatusCodes.BAD_REQUEST,
      'That photo upload is invalid. Please try again.',
    );
  }

  const bucket = createUserClient(auth.accessToken).storage.from(MEDIA_BUCKET);
  const { data: uploaded } = await bucket.exists(path);
  if (uploaded !== true) {
    throw new AmityError(
      StatusCodes.BAD_REQUEST,
      "We couldn't find your photo. Please upload it again.",
    );
  }

  const [previous] = await admin
    .select({ avatarPath: users.avatarPath })
    .from(users)
    .where(eq(users.id, auth.user.id));
  if (!previous) throw NO_USER();

  await admin.update(users).set({ avatarPath: path }).where(eq(users.id, auth.user.id));

  if (previous.avatarPath && previous.avatarPath !== path) {
    const { error } = await bucket.remove([previous.avatarPath]);
    if (error) LOGGER.warn(`Could not delete replaced avatar: ${error.message}`);
  }

  return getProfile(auth);
}

async function signAvatarUrl(auth: AuthLocals, path: string) {
  const { data, error } = await createUserClient(auth.accessToken)
    .storage.from(MEDIA_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

  if (error) throw new Error(`Could not sign avatar URL: ${error.message}`);

  return data.signedUrl;
}
