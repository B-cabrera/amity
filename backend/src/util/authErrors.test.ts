import { describe, expect, it } from 'vitest';
import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthUnknownError,
} from '@supabase/supabase-js';
import { AuthErrorKind, classifyAuthError } from './authErrors.ts';

describe('classifyAuthError', () => {
  it.each([
    ['429', new AuthApiError('slow down', 429, undefined), AuthErrorKind.RateLimited],
    ['a network failure', new AuthRetryableFetchError('offline', 0), AuthErrorKind.Outage],
    [
      'a 502 from the gateway',
      new AuthRetryableFetchError('bad gateway', 502),
      AuthErrorKind.Outage,
    ],
    ['a 500 API error', new AuthApiError('boom', 500, undefined), AuthErrorKind.Outage],
    ['an unreadable response', new AuthUnknownError('???', null), AuthErrorKind.Outage],
    ['an invalid token (403)', new AuthApiError('bad jwt', 403, 'bad_jwt'), AuthErrorKind.Rejected],
    [
      'an expired code (403)',
      new AuthApiError('expired', 403, 'otp_expired'),
      AuthErrorKind.Rejected,
    ],
    ['a revoked session', new AuthSessionMissingError(), AuthErrorKind.Rejected],
  ] as const)('treats %s as %s', (_, error, expected) => {
    expect(classifyAuthError(error)).toBe(expected);
  });
});
