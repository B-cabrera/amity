import { describe, expect, it } from 'vitest';
import type { Response } from 'express';
import { getAuth } from './auth.guard.ts';

describe('getAuth', () => {
  it('returns what the guard verified', () => {
    const auth = { user: { id: 'user-123' }, accessToken: 'token' };
    expect(getAuth({ locals: { auth } } as unknown as Response)).toBe(auth);
  });

  it('fails loudly on a route that forgot the guard', () => {
    expect(() => getAuth({ locals: {} } as unknown as Response)).toThrow('guardProtectedRoutes');
  });
});
