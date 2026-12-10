import { and, eq, isNull } from 'drizzle-orm';
import { StatusCodes } from 'http-status-codes';
import type {
  CompleteProfileRequest,
  EditProfileRequest,
  ProfileResponse,
  UploadUrlResponse,
} from '@amity/validation';
import { admin, dbAs } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { createUserClient } from '../db/supabase.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { AmityError } from '../util/AmityError.ts';
import { avatarPath, MEDIA_BUCKET, SIGNED_URL_TTL_SECONDS } from '../util/storage.ts';

const NO_USER = () => new AmityError(StatusCodes.NOT_FOUND, 'User does not exist.');

export async function getProfile(auth: AuthLocals): Promise<ProfileResponse> {
  const [row] = await dbAs(auth).rls((tx) =>
    tx
      .select({
        id: users.id,
        firstName: users.firstName,
        bio: users.bio,
        profileCompletedAt: users.profileCompletedAt,
      })
      .from(users)
      .where(eq(users.id, auth.user.id)),
  );

  if (!row) throw NO_USER();

  return {
    id: row.id,
    firstName: row.firstName,
    bio: row.bio,
    avatarUrl: await signedAvatarUrl(auth),
    profileComplete: row.profileCompletedAt !== null,
  };
}

export async function completeProfile(auth: AuthLocals, values: CompleteProfileRequest) {
  if (!(await hasAvatar(auth))) {
    throw new AmityError(StatusCodes.BAD_REQUEST, 'Add a profile photo first.');
  }

  const completed = await admin
    .update(users)
    .set({ firstName: values.firstName, bio: values.bio || null, profileCompletedAt: new Date() })
    .where(and(eq(users.id, auth.user.id), isNull(users.profileCompletedAt)))
    .returning({ id: users.id });

  if (completed.length === 0) {
    const [existing] = await admin
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, auth.user.id));

    if (!existing) throw NO_USER();
    throw new AmityError(StatusCodes.CONFLICT, 'Profile has already been completed.');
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
    .createSignedUploadUrl(avatarPath(auth.user.id), { upsert: true });

  if (error) throw new Error(`Could not create avatar upload URL: ${error.message}`);

  return data;
}

async function hasAvatar(auth: AuthLocals) {
  const { data } = await createUserClient(auth.accessToken)
    .storage.from(MEDIA_BUCKET)
    .exists(avatarPath(auth.user.id));

  return data === true;
}

async function signedAvatarUrl(auth: AuthLocals) {
  if (!(await hasAvatar(auth))) return null;

  const { data, error } = await createUserClient(auth.accessToken)
    .storage.from(MEDIA_BUCKET)
    .createSignedUrl(avatarPath(auth.user.id), SIGNED_URL_TTL_SECONDS);

  if (error) throw new Error(`Could not sign avatar URL: ${error.message}`);

  return data.signedUrl;
}
