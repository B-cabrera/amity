import { api } from '@amity/validation';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}));

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

/** The app's own client talking to the sample server, set up the way `_layout` does it. */
async function clientFor(apiUrl: string) {
  vi.stubEnv('EXPO_PUBLIC_API_URL', apiUrl);
  const [{ call }, { setTransport }, { sampleTransport }] = await Promise.all([
    import('@/api/client'),
    import('@/api/ApiError'),
    import('./index'),
  ]);
  setTransport(sampleTransport);
  return call;
}

// the first is what the preview workflow uses while no API is hosted
it.each(['https://api-not-set.invalid', 'http://localhost:8090/', 'https://x.test/api'])(
  'signs in and loads the profile when the API URL is %s',
  async (apiUrl) => {
    const call = await clientFor(apiUrl);
    await call(api.auth.requestOtp, { phoneNumber: '2025550123' });
    await call(api.auth.verifyOtp, { phoneNumber: '2025550123', code: '123456' });
    expect((await call(api.me.getProfile)).onboardingStep).toBe('photo');
  },
);
