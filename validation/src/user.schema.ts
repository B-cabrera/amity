import { z } from 'zod';

export const FIRST_NAME_MAX = 30;
export const BIO_MAX = 150;

const firstNameSchema = z
  .string({ error: 'First name is required.' })
  .trim()
  .min(1, 'First name is required.')
  .max(FIRST_NAME_MAX, `First name must be ${FIRST_NAME_MAX} characters or fewer.`)
  .regex(
    /^[\p{L}\p{M}' -]+$/u,
    'First name can only contain letters, spaces, hyphens and apostrophes.',
  );

const bioSchema = z
  .string({ error: 'Bio must be text.' })
  .trim()
  .max(BIO_MAX, `Bio must be ${BIO_MAX} characters or fewer.`);

export const completeProfileSchema = z.object({
  firstName: firstNameSchema,
  bio: bioSchema.optional(),
});
export type CompleteProfileRequest = z.input<typeof completeProfileSchema>;

export const editProfileSchema = z
  .object({
    firstName: firstNameSchema.optional(),
    bio: bioSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Nothing to update.',
  });
export type EditProfileRequest = z.input<typeof editProfileSchema>;

export const setAvatarSchema = z.object({
  path: z.string({ error: 'Photo path is required.' }).min(1, 'Photo path is required.'),
});
export type SetAvatarRequest = z.input<typeof setAvatarSchema>;

export type Avatar = {
  url: string;
  /** Changes only when the photo does, unlike the signed URL; use it as the image cache key. */
  cacheKey: string;
};

export type ProfileResponse = {
  id: string;
  firstName: string | null;
  bio: string | null;
  avatar: Avatar | null;
  profileComplete: boolean;
};

export type UploadUrlResponse = {
  path: string;
  token: string;
  signedUrl: string;
};
