import { completeProfileSchema, type CompleteProfileRequest } from '@amity/validation';

export type ProfileDetailsErrors = Partial<Record<'firstName' | 'bio', string>>;

export type ProfileDetailsResult =
  | { success: true; data: CompleteProfileRequest }
  | { success: false; errors: ProfileDetailsErrors };

/** Runs the server's schema so the form shows the same messages the API would return. */
export function validateProfileDetails(input: {
  firstName: string;
  bio: string;
}): ProfileDetailsResult {
  const parsed = completeProfileSchema.safeParse({
    firstName: input.firstName,
    bio: input.bio.trim() === '' ? undefined : input.bio,
  });

  if (parsed.success) return { success: true, data: parsed.data };

  const errors: ProfileDetailsErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if ((field === 'firstName' || field === 'bio') && !errors[field]) errors[field] = issue.message;
  }
  return { success: false, errors };
}
