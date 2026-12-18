import { saveAboutSchema, type Gender, type SaveAboutRequest } from '@amity/validation';
import { birthdateToIso } from './birthdate';

const FIELDS = ['firstName', 'birthdate', 'gender', 'genderSelfDescribed', 'bio'] as const;
type Field = (typeof FIELDS)[number];

export type ProfileDetailsErrors = Partial<Record<Field, string>>;

export type ProfileDetailsResult =
  { success: true; data: SaveAboutRequest } | { success: false; errors: ProfileDetailsErrors };

/** Runs the server's schema so the form shows the same messages the API would return. */
export function validateProfileDetails(input: {
  firstName: string;
  /** As typed, MM/DD/YYYY. */
  birthdate: string;
  gender: Gender | null;
  genderSelfDescribed: string;
  bio: string;
}): ProfileDetailsResult {
  const parsed = saveAboutSchema.safeParse({
    firstName: input.firstName,
    // an incomplete or impossible date fails the schema's own "Enter your birthday." check
    birthdate: birthdateToIso(input.birthdate) ?? '',
    gender: input.gender ?? undefined,
    genderSelfDescribed:
      input.genderSelfDescribed.trim() === '' ? undefined : input.genderSelfDescribed,
    bio: input.bio.trim() === '' ? undefined : input.bio,
  });

  if (parsed.success) return { success: true, data: parsed.data };

  const errors: ProfileDetailsErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (FIELDS.includes(field as Field) && !errors[field as Field]) {
      errors[field as Field] = issue.message;
    }
  }
  return { success: false, errors };
}
