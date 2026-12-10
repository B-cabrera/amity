import { RequestHandler, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { User } from '@supabase/supabase-js';
import { createAuthClient } from '../db/supabase.ts';
import { AmityError } from '../util/AmityError.ts';
import { AuthErrorKind, classifyAuthError } from '../util/authErrors.ts';

const BEARER_TOKEN = /^bearer\s+(\S+)\s*$/i;

export type AuthLocals = {
  user: User;
  accessToken: string;
};

export const guardProtectedRoutes: RequestHandler = async (req, res, next) => {
  const accessToken = req.get('Authorization')?.match(BEARER_TOKEN)?.[1];

  if (!accessToken) {
    throw new AmityError(StatusCodes.UNAUTHORIZED, 'Unauthorized');
  }

  const { data, error } = await createAuthClient().auth.getUser(accessToken);

  // a 401 would make the app refresh its session, which doesn't help when Supabase is down
  if (error && classifyAuthError(error) === AuthErrorKind.Outage) {
    throw new AmityError(StatusCodes.BAD_GATEWAY, 'Could not verify session. Please try again.');
  }

  if (error || !data.user) {
    throw new AmityError(StatusCodes.UNAUTHORIZED, 'Unauthorized');
  }

  const auth: AuthLocals = { user: data.user, accessToken };
  res.locals.auth = auth;
  next();
};

/** The verified caller: the only place handlers may get the user's identity from. */
export function getAuth(res: Response): AuthLocals {
  const auth = res.locals.auth as AuthLocals | undefined;

  if (!auth) {
    throw new Error('getAuth() used on a route without guardProtectedRoutes');
  }

  return auth;
}
