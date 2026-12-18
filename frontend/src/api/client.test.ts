import { api } from '@amity/validation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR_STATUS } from './ApiError';
import { call, setSessionExpiredHandler } from './client';
import { getAccessToken, getRefreshToken, saveTokens } from './tokens';

const store = new Map<string, string>();

vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => store.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void store.set(key, value),
  deleteItemAsync: async (key: string) => void store.delete(key),
}));

type Route = (init: RequestInit & { url: string }) => Response | Promise<Response>;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const PROFILE = { id: 'u1', firstName: 'Sam', bio: null, avatar: null, profileComplete: true };

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const requests = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    url,
    method: init.method,
    authorization: (init.headers as Record<string, string>).Authorization,
    body: init.body === undefined ? undefined : JSON.parse(init.body as string),
  }));

function serve(route: Route) {
  fetchMock.mockImplementation(async (url, init) => route({ ...init, url }));
}

const bearer = (init: RequestInit) => (init.headers as Record<string, string>).Authorization;

beforeEach(async () => {
  store.clear();
  vi.stubGlobal('fetch', fetchMock);
  setSessionExpiredHandler(null);
});

describe('call', () => {
  it('posts the body as JSON to the endpoint without a token when unprotected', async () => {
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    serve(() => json(200, { userId: 'u1', accessToken: 'a', refreshToken: 'r' }));

    const session = await call(api.auth.verifyOtp, { phoneNumber: '2025550123', code: '123456' });

    expect(session).toEqual({ userId: 'u1', accessToken: 'a', refreshToken: 'r' });
    expect(requests()).toEqual([
      {
        url: 'http://api.test/api/auth/verify',
        method: 'POST',
        authorization: undefined,
        body: { phoneNumber: '2025550123', code: '123456' },
      },
    ]);
  });

  it('sends the access token to protected endpoints', async () => {
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    serve(() => json(200, PROFILE));

    await expect(call(api.me.getProfile)).resolves.toEqual(PROFILE);
    expect(requests()).toEqual([
      {
        url: 'http://api.test/api/me/profile',
        method: 'GET',
        authorization: 'Bearer access-1',
        body: undefined,
      },
    ]);
  });

  it('resolves 204 responses with undefined', async () => {
    serve(() => new Response(null, { status: 204 }));

    await expect(call(api.auth.requestOtp, { phoneNumber: '2025550123' })).resolves.toBeUndefined();
  });

  it("throws the server's message and validation errors", async () => {
    serve(() =>
      json(400, { message: 'Invalid request.', validationErrors: ['Enter the 6-digit code.'] }),
    );

    const error = await call(api.auth.verifyOtp, { phoneNumber: '2025550123', code: '1' }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      message: 'Invalid request.',
      validationErrors: ['Enter the 6-digit code.'],
    });
  });

  it("keeps the server's error code so screens can react to it", async () => {
    serve(() => json(400, { message: 'Add a profile photo first.', code: 'avatar_required' }));

    const error = await call(api.me.saveAbout, {
      firstName: 'Sam',
      birthdate: '1995-06-01',
      gender: 'woman',
    }).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 400, code: 'avatar_required', validationErrors: [] });
  });

  it('falls back to a generic message when the error body is not JSON', async () => {
    serve(() => new Response('<html>Bad Gateway</html>', { status: 502 }));

    await expect(call(api.auth.requestOtp, { phoneNumber: '2025550123' })).rejects.toMatchObject({
      status: 502,
      message: 'Something went wrong. Please try again.',
    });
  });

  it('turns a network failure into an ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await expect(call(api.auth.requestOtp, { phoneNumber: '2025550123' })).rejects.toMatchObject({
      status: NETWORK_ERROR_STATUS,
    });
  });
});

describe('session refresh', () => {
  const rotatingServer =
    (
      refreshResponse: () => Response = () =>
        json(200, { userId: 'u1', accessToken: 'access-2', refreshToken: 'refresh-2' }),
    ): Route =>
    (init) => {
      if (init.url.endsWith('/auth/refresh')) return refreshResponse();
      return bearer(init) === 'Bearer access-2'
        ? json(200, PROFILE)
        : json(401, { message: 'Unauthorized' });
    };

  it('refreshes an expired access token once and retries with the new one', async () => {
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    serve(rotatingServer());

    await expect(call(api.me.getProfile)).resolves.toEqual(PROFILE);

    expect(requests().map(({ url, authorization, body }) => [url, authorization ?? body])).toEqual([
      ['http://api.test/api/me/profile', 'Bearer access-1'],
      ['http://api.test/api/auth/refresh', { refreshToken: 'refresh-1' }],
      ['http://api.test/api/me/profile', 'Bearer access-2'],
    ]);
    expect(await getAccessToken()).toBe('access-2');
    expect(await getRefreshToken()).toBe('refresh-2');
  });

  it('shares one refresh between concurrent requests', async () => {
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    serve(rotatingServer());

    await Promise.all([call(api.me.getProfile), call(api.me.getProfile), call(api.me.getProfile)]);

    expect(requests().filter(({ url }) => url.endsWith('/auth/refresh'))).toHaveLength(1);
  });

  it('retries without refreshing when another request already rotated the token', async () => {
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    serve(async (init) => {
      if (init.url.endsWith('/auth/refresh')) throw new Error('should not refresh');
      if (bearer(init) === 'Bearer access-1') {
        await saveTokens({ accessToken: 'access-2', refreshToken: 'refresh-2' });
        return json(401, { message: 'Unauthorized' });
      }
      return json(200, PROFILE);
    });

    await expect(call(api.me.getProfile)).resolves.toEqual(PROFILE);
  });

  it('ends the session when the refresh is rejected', async () => {
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    const onExpired = vi.fn();
    setSessionExpiredHandler(onExpired);
    serve(rotatingServer(() => json(401, { message: 'Session expired. Please log in again.' })));

    await expect(call(api.me.getProfile)).rejects.toMatchObject({ status: 401 });

    expect(onExpired).toHaveBeenCalledOnce();
    expect(await getAccessToken()).toBeNull();
    expect(await getRefreshToken()).toBeNull();
  });

  it('keeps the session when the refresh fails for any other reason', async () => {
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    const onExpired = vi.fn();
    setSessionExpiredHandler(onExpired);
    serve(
      rotatingServer(() => json(502, { message: 'Could not refresh session. Please try again.' })),
    );

    await expect(call(api.me.getProfile)).rejects.toMatchObject({ status: 502 });

    expect(onExpired).not.toHaveBeenCalled();
    expect(await getRefreshToken()).toBe('refresh-1');
  });

  it('ends the session without calling the server when no refresh token is stored', async () => {
    const onExpired = vi.fn();
    setSessionExpiredHandler(onExpired);
    serve(rotatingServer());

    await expect(call(api.me.getProfile)).rejects.toMatchObject({ status: 401 });

    expect(onExpired).toHaveBeenCalledOnce();
    expect(requests().filter(({ url }) => url.endsWith('/auth/refresh'))).toHaveLength(0);
  });

  it('does not refresh when an unprotected endpoint returns 401', async () => {
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    serve(() => json(401, { message: 'That code is invalid or has expired.' }));

    await expect(
      call(api.auth.verifyOtp, { phoneNumber: '2025550123', code: '000000' }),
    ).rejects.toMatchObject({ status: 401, message: 'That code is invalid or has expired.' });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(await getRefreshToken()).toBe('refresh-1');
  });
});
