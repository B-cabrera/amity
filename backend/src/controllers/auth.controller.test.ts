import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { AuthRetryableFetchError, AuthSessionMissingError } from '@supabase/supabase-js';
import { createApp } from '../app.ts';
import { createAuthClient } from '../db/supabase.ts';
import { apiError, fakeAuthClient } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');

const app = createApp();
const session = { access_token: 'access', refresh_token: 'refresh' };
const user = { id: 'user-123' };
const sessionBody = { userId: 'user-123', accessToken: 'access', refreshToken: 'refresh' };

const postOtp = (phoneNumber: unknown) => request(app).post('/api/auth/otp').send({ phoneNumber });
const postVerify = (code = '123456') =>
  request(app).post('/api/auth/verify').send({ phoneNumber: '(206) 555-0123', code });
const postRefresh = (body: object = { refreshToken: 'old' }) =>
  request(app).post('/api/auth/refresh').send(body);

describe('POST /api/auth/otp', () => {
  it('sends a code to the normalized number and answers the same for every number', async () => {
    const signInWithOtp = vi.fn(async (_args: object) => ({ error: null }));
    fakeAuthClient({ signInWithOtp });

    const res = await postOtp('(206) 555-0123');

    expect(res.status).toBe(204);
    expect(res.body).toEqual({});
    expect(signInWithOtp).toHaveBeenCalledWith({ phone: '+12065550123' });
  });

  it.each(['+44 20 7946 0958', '123', undefined])(
    'rejects %s without calling Supabase',
    async (phoneNumber) => {
      const res = await postOtp(phoneNumber);

      expect(res.status).toBe(400);
      expect(res.body.validationErrors).toHaveLength(1);
      expect(createAuthClient).not.toHaveBeenCalled();
    },
  );

  it('passes on Supabase rate limiting as 429', async () => {
    fakeAuthClient({ signInWithOtp: async () => ({ error: apiError(429) }) });

    expect((await postOtp('2065550123')).status).toBe(429);
  });

  it.each([
    ['an SMS provider refusal', apiError(400, 'twilio: unverified number')],
    ['a network failure', new AuthRetryableFetchError('twilio unreachable', 0)],
  ])('reports %s as 502 without leaking details', async (_, error) => {
    fakeAuthClient({ signInWithOtp: async () => ({ error }) });

    const res = await postOtp('2065550123');

    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain('twilio');
  });
});

describe('POST /api/auth/verify', () => {
  it('passes the normalized number and code to Supabase and returns the session', async () => {
    const verifyOtp = vi.fn(async (_args: object) => ({ data: { session, user }, error: null }));
    fakeAuthClient({ verifyOtp });

    const res = await postVerify('012345');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(sessionBody);
    expect(verifyOtp).toHaveBeenCalledWith({ phone: '+12065550123', token: '012345', type: 'sms' });
  });

  it.each([
    ['a 403', apiError(403)],
    ['a 400', apiError(400)],
    ['a 422', apiError(422)],
    ['a missing session', new AuthSessionMissingError()],
  ])('gives the same 401 when Supabase rejects the code with %s', async (_, error) => {
    fakeAuthClient({ verifyOtp: async () => ({ data: { session: null, user: null }, error }) });

    const res = await postVerify();

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: 'That code is invalid or has expired.' });
  });

  it('answers 401 when Supabase returns no session', async () => {
    fakeAuthClient({ verifyOtp: async () => ({ data: { session: null, user }, error: null }) });

    expect((await postVerify()).status).toBe(401);
  });

  it('answers 502, not "invalid code", when Supabase is down', async () => {
    fakeAuthClient({ verifyOtp: async () => ({ data: {}, error: apiError(500) }) });

    expect((await postVerify()).status).toBe(502);
  });

  it('rejects malformed codes without calling Supabase', async () => {
    expect((await postVerify('12345')).status).toBe(400);
    expect(createAuthClient).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/refresh', () => {
  it('passes the refresh token to Supabase and returns the rotated session', async () => {
    const refreshSession = vi.fn(async (_args: object) => ({
      data: { session, user },
      error: null,
    }));
    fakeAuthClient({ refreshSession });

    const res = await postRefresh();

    expect(res.status).toBe(200);
    expect(res.body).toEqual(sessionBody);
    expect(refreshSession).toHaveBeenCalledWith({ refresh_token: 'old' });
  });

  it.each([
    ['a 400', apiError(400)],
    ['a 401', apiError(401)],
    ['a 403', apiError(403)],
    ['a revoked session', new AuthSessionMissingError()],
  ])('answers 401 (sign out) when Supabase rejects the token with %s', async (_, error) => {
    fakeAuthClient({
      refreshSession: async () => ({ data: { session: null, user: null }, error }),
    });

    expect((await postRefresh()).status).toBe(401);
  });

  it('answers 401 when Supabase returns no session', async () => {
    fakeAuthClient({
      refreshSession: async () => ({ data: { session: null, user: null }, error: null }),
    });

    expect((await postRefresh()).status).toBe(401);
  });

  it.each([
    ['rate limiting', apiError(429), 429],
    ['a 5xx', apiError(503), 502],
    ['a network failure', new AuthRetryableFetchError('offline', 0), 502],
  ])('keeps the session (no 401) on %s', async (_, error, expected) => {
    fakeAuthClient({
      refreshSession: async () => ({ data: { session: null, user: null }, error }),
    });

    expect((await postRefresh()).status).toBe(expected);
  });

  it.each([{}, { refreshToken: '' }, { refreshToken: 42 }])(
    'rejects %o without calling Supabase',
    async (body) => {
      expect((await postRefresh(body)).status).toBe(400);
      expect(createAuthClient).not.toHaveBeenCalled();
    },
  );
});

describe('POST /api/auth/logout', () => {
  const signedInWith = (signOut: (...args: never[]) => Promise<unknown>) =>
    fakeAuthClient({ getUser: async () => ({ data: { user }, error: null }) }, { signOut });

  it('revokes only the current session', async () => {
    const signOut = vi.fn(async (_token: string, _scope: string) => ({ error: null }));
    signedInWith(signOut);

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', 'Bearer token-abc');

    expect(res.status).toBe(204);
    expect(signOut).toHaveBeenCalledWith('token-abc', 'local');
  });

  it('answers 502 when Supabase fails to revoke it', async () => {
    signedInWith(async () => ({ error: apiError(500) }));

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', 'Bearer token-abc');

    expect(res.status).toBe(502);
  });

  it('requires a session', async () => {
    expect((await request(app).post('/api/auth/logout')).status).toBe(401);
  });
});
