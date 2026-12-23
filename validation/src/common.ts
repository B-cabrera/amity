import { z } from 'zod';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

export { ZodError as ValidationError } from 'zod';

export const phoneNumberSchema = z
  .string({ error: 'Phone number is required.' })
  .transform((value, ctx) => {
    const parsed = parsePhoneNumberFromString(value, 'US');

    if (!parsed?.isValid() || parsed.country !== 'US') {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid US phone number.' });
      return z.NEVER;
    }

    return parsed.number;
  });

export const ErrorCode = {
  AvatarRequired: 'avatar_required',
  /** An earlier onboarding step is missing; refetch the profile and go to its onboardingStep. */
  OnboardingIncomplete: 'onboarding_incomplete',
  /** The pod chat is locked until the caller posts their intro (POST /pods/:podId/intro). */
  IntroRequired: 'intro_required',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export type ErrorResponse = {
  message: string;
  /** Set when the client has to react to this error, not just show the message. */
  code?: ErrorCode;
  validationErrors?: string[];
};
