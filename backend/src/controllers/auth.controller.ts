import { RequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { AuthError } from '@supabase/supabase-js';
import type {
  RefreshSessionRequest,
  RequestOtpRequest,
  SessionResponse,
  VerifyOtpRequest,
} from '@amity/validation';
import { createAuthClient } from '../db/supabase.ts';
import { getAuth } from '../middlewares/auth.guard.ts';
import { AmityError } from '../util/AmityError.ts';
import { AuthErrorKind, classifyAuthError } from '../util/authErrors.ts';
import { getLogger } from '../logger.ts';

const LOGGER = getLogger('auth.controller.ts');

const tooManyRequests = () =>
  new AmityError(StatusCodes.TOO_MANY_REQUESTS, 'Too many attempts. Please try again later.');

const upstreamFailure = (what: string, error: AuthError) => {
  LOGGER.error(`${what}: ${error.message}`);
  return new AmityError(
    StatusCodes.BAD_GATEWAY,
    `Could not ${what.toLowerCase()}. Please try again.`,
  );
};

const toSession = (data: {
  user: { id: string } | null;
  session: { access_token: string; refresh_token: string } | null;
}): SessionResponse | null =>
  data.user && data.session
    ? {
        userId: data.user.id,
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      }
    : null;

// Signup and login are the same request, so the response never reveals whether a number has an account.
export const requestOtp: RequestHandler = async (req, res) => {
  const { phoneNumber } = req.body as RequestOtpRequest;

  const { error } = await createAuthClient().auth.signInWithOtp({ phone: phoneNumber });

  if (error) {
    if (classifyAuthError(error) === AuthErrorKind.RateLimited) throw tooManyRequests();
    throw upstreamFailure('Send verification code', error);
  }

  res.status(StatusCodes.NO_CONTENT).end();
};

export const verifyOtp: RequestHandler = async (req, res) => {
  const { phoneNumber, code } = req.body as VerifyOtpRequest;
  const invalidCode = () =>
    new AmityError(StatusCodes.UNAUTHORIZED, 'That code is invalid or has expired.');

  const { data, error } = await createAuthClient().auth.verifyOtp({
    phone: phoneNumber,
    token: code,
    type: 'sms',
  });

  if (error) {
    switch (classifyAuthError(error)) {
      case AuthErrorKind.RateLimited:
        throw tooManyRequests();
      case AuthErrorKind.Outage:
        throw upstreamFailure('Verify code', error);
      case AuthErrorKind.Rejected:
        throw invalidCode();
    }
  }

  const session = toSession(data);
  if (!session) throw invalidCode();

  res.status(StatusCodes.OK).json(session);
};

// 401 tells the app the session is over and to sign out; any other error keeps its tokens for a retry.
export const refreshSession: RequestHandler = async (req, res) => {
  const { refreshToken } = req.body as RefreshSessionRequest;
  const sessionOver = () =>
    new AmityError(StatusCodes.UNAUTHORIZED, 'Session expired. Please log in again.');

  const { data, error } = await createAuthClient().auth.refreshSession({
    refresh_token: refreshToken,
  });

  if (error) {
    switch (classifyAuthError(error)) {
      case AuthErrorKind.RateLimited:
        throw tooManyRequests();
      case AuthErrorKind.Outage:
        throw upstreamFailure('Refresh session', error);
      case AuthErrorKind.Rejected:
        throw sessionOver();
    }
  }

  const session = toSession(data);
  if (!session) throw sessionOver();

  res.status(StatusCodes.OK).json(session);
};

export const logOut: RequestHandler = async (req, res) => {
  const { accessToken } = getAuth(res);
  const { error } = await createAuthClient().auth.admin.signOut(accessToken, 'local');

  if (error) throw upstreamFailure('Log out', error);

  res.status(StatusCodes.NO_CONTENT).end();
};
