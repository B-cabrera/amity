import { describe, expect, it } from 'vitest';
import {
  completeProfileSchema,
  editProfileSchema,
  phoneNumberSchema,
  verifyOtpSchema,
} from './index.ts';

describe('phoneNumberSchema', () => {
  it.each(['(206) 555-0123', '206-555-0123', '+1 206 555 0123', '12065550123'])(
    'normalizes %s to E.164',
    (input) => {
      expect(phoneNumberSchema.parse(input)).toBe('+12065550123');
    },
  );

  it.each(['123', 'not a number', '+44 20 7946 0958', '+1 604 555 0123', '', 2065550123])(
    'rejects %s (invalid, non-US or not a string)',
    (input) => {
      expect(phoneNumberSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('verifyOtpSchema', () => {
  it('accepts a 6-digit code', () => {
    expect(verifyOtpSchema.safeParse({ phoneNumber: '2065550123', code: '012345' }).success).toBe(
      true,
    );
  });

  it.each(['12345', '1234567', '12a456', 123456])('rejects the code %s', (code) => {
    expect(verifyOtpSchema.safeParse({ phoneNumber: '2065550123', code }).success).toBe(false);
  });
});

describe('completeProfileSchema', () => {
  it('trims and accepts names with accents, spaces, hyphens and apostrophes', () => {
    const parsed = completeProfileSchema.parse({ firstName: "  Zoë Ann-Marie O'Neil " });
    expect(parsed.firstName).toBe("Zoë Ann-Marie O'Neil");
  });

  it.each([
    { firstName: '   ' },
    { firstName: 'Sam<script>' },
    { firstName: 'a'.repeat(31) },
    { firstName: 'Sam', bio: 'a'.repeat(151) },
  ])('rejects %o', (body) => {
    expect(completeProfileSchema.safeParse(body).success).toBe(false);
  });

  it('drops unknown fields', () => {
    expect(completeProfileSchema.parse({ firstName: 'Sam', profileCompletedAt: 'now' })).toEqual({
      firstName: 'Sam',
    });
  });
});

describe('editProfileSchema', () => {
  it('needs at least one field', () => {
    expect(editProfileSchema.safeParse({}).success).toBe(false);
    expect(editProfileSchema.safeParse({ bio: '' }).success).toBe(true);
  });
});
