import {
  AuthUnknownError,
  isAuthApiError,
  isAuthRetryableFetchError,
  type AuthError,
} from '@supabase/supabase-js';
import { StatusCodes } from 'http-status-codes';

export enum AuthErrorKind {
  RateLimited = 'rate_limited',
  Outage = 'outage',
  Rejected = 'rejected',
}

export function classifyAuthError(error: AuthError): AuthErrorKind {
  if (isAuthApiError(error) && error.status === StatusCodes.TOO_MANY_REQUESTS)
    return AuthErrorKind.RateLimited;

  if (
    isAuthRetryableFetchError(error) ||
    error instanceof AuthUnknownError ||
    (isAuthApiError(error) && error.status >= StatusCodes.INTERNAL_SERVER_ERROR)
  ) {
    return AuthErrorKind.Outage;
  }

  // the default because a revoked session comes back as AuthSessionMissingError, not AuthApiError
  return AuthErrorKind.Rejected;
}
