import { describe, expect, it, vi } from 'vitest';
import { onTokensSaved, saveTokens } from './tokens';

vi.mock('expo-secure-store', () => ({
  setItemAsync: async () => undefined,
}));

describe('onTokensSaved', () => {
  it('tells listeners the new access token until they unsubscribe', async () => {
    const listener = vi.fn();
    const unsubscribe = onTokensSaved(listener);

    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    unsubscribe();
    await saveTokens({ accessToken: 'access-2', refreshToken: 'refresh-2' });

    expect(listener.mock.calls).toEqual([['access-1']]);
  });
});
