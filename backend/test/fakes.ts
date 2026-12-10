import { vi } from 'vitest';
import { AuthApiError, type SupabaseClient } from '@supabase/supabase-js';
import { createAuthClient, createUserClient } from '../src/db/supabase.ts';

export const jwtWith = (payload: object) => {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
};

export const apiError = (status: number, message = 'error') =>
  new AuthApiError(message, status, undefined);

type Methods = Record<string, (...args: never[]) => unknown>;

export function fakeAuthClient(auth: Methods, admin: Methods = {}) {
  const client = { auth: { ...auth, admin } } as unknown as SupabaseClient;
  vi.mocked(createAuthClient).mockReturnValue(client);
}

export function signedInAs(userId: string) {
  const getUser = vi.fn(async (_token: string) => ({
    data: { user: { id: userId } },
    error: null,
  }));
  fakeAuthClient({ getUser });
  return getUser;
}

export function fakeStorage(bucket: Methods) {
  const from = vi.fn((_bucket: string) => bucket);
  const client = { storage: { from } } as unknown as SupabaseClient;
  vi.mocked(createUserClient).mockReturnValue(client);
  return from;
}
