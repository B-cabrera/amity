import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { AuthRetryableFetchError, AuthSessionMissingError } from '@supabase/supabase-js';
import { createApp } from './app.ts';
import { createAuthClient } from './db/supabase.ts';
import { getProfile } from './repos/user.repo.ts';
import { apiError, fakeAuthClient, signedInAs } from '../test/fakes.ts';

vi.mock('./db/supabase.ts');
vi.mock('./repos/user.repo.ts');

const app = createApp();

describe('responses are always JSON', () => {
  it('answers unknown routes with a JSON 404', async () => {
    const res = await request(app).get('/api/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Not found.' });
  });

  it('answers malformed JSON with a JSON 400', async () => {
    const res = await request(app)
      .post('/api/auth/otp')
      .set('Content-Type', 'application/json')
      .send('{"phoneNumber": ');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Invalid request body.' });
  });

  it('answers oversized bodies with a JSON 413', async () => {
    const res = await request(app)
      .post('/api/auth/otp')
      .send({ phoneNumber: 'x'.repeat(200_000) });

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ message: 'Invalid request body.' });
  });

  it('hides unexpected errors behind a generic JSON 500', async () => {
    fakeAuthClient({
      signInWithOtp: async () => {
        throw new Error('connection string with a secret in it');
      },
    });

    const res = await request(app).post('/api/auth/otp').send({ phoneNumber: '2065550123' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Something went wrong.' });
  });

  it('serves a health check', async () => {
    expect((await request(app).get('/health')).status).toBe(200);
  });
});

describe('auth guard', () => {
  it.each([undefined, 'Basic abc', 'Bearer', 'Bearer a b', 'token-abc'])(
    'rejects the Authorization header %s without calling Supabase',
    async (header) => {
      const req = request(app).get('/api/me/profile');
      const res = await (header ? req.set('Authorization', header) : req);

      expect(res.status).toBe(401);
      expect(createAuthClient).not.toHaveBeenCalled();
      expect(getProfile).not.toHaveBeenCalled();
    },
  );

  it.each(['Bearer token-abc', 'bearer token-abc', 'BEARER   token-abc  '])(
    'verifies the token from %s with Supabase and lets the request through',
    async (header) => {
      const getUser = signedInAs('user-123');

      const res = await request(app).get('/api/me/profile').set('Authorization', header);

      expect(res.status).toBe(200);
      expect(getUser).toHaveBeenCalledWith('token-abc');
    },
  );

  it.each([
    ['an invalid token', apiError(403)],
    ['a revoked session', new AuthSessionMissingError()],
  ])('rejects %s with 401', async (_, error) => {
    fakeAuthClient({ getUser: async () => ({ data: { user: null }, error }) });

    const res = await request(app).get('/api/me/profile').set('Authorization', 'Bearer forged');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: 'Unauthorized' });
    expect(getProfile).not.toHaveBeenCalled();
  });

  it.each([
    ['unreachable', new AuthRetryableFetchError('offline', 0)],
    ['failing', apiError(500)],
  ])('answers 502, not 401, when Supabase is %s', async (_, error) => {
    fakeAuthClient({ getUser: async () => ({ data: { user: null }, error }) });

    const res = await request(app).get('/api/me/profile').set('Authorization', 'Bearer token');

    expect(res.status).toBe(502);
    expect(getProfile).not.toHaveBeenCalled();
  });
});
