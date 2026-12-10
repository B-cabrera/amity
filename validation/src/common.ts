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

export type ErrorResponse = {
  message: string;
  validationErrors?: string[];
};
