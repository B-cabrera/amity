import { z } from 'zod';
import { phoneNumberSchema } from './common.ts';

export const requestOtpSchema = z.object({
  phoneNumber: phoneNumberSchema,
});
export type RequestOtpRequest = z.input<typeof requestOtpSchema>;

export const verifyOtpSchema = requestOtpSchema.extend({
  code: z
    .string({ error: 'Verification code is required.' })
    .regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});
export type VerifyOtpRequest = z.input<typeof verifyOtpSchema>;

export const refreshSessionSchema = z.object({
  refreshToken: z
    .string({ error: 'Refresh token is required.' })
    .min(1, 'Refresh token is required.'),
});
export type RefreshSessionRequest = z.input<typeof refreshSessionSchema>;

export type SessionResponse = {
  userId: string;
  accessToken: string;
  refreshToken: string;
};
