import * as SecureStore from 'expo-secure-store';

export type SessionTokens = { accessToken: string; refreshToken: string };

const ACCESS_KEY = 'amity.accessToken';
const REFRESH_KEY = 'amity.refreshToken';

type TokensListener = (accessToken: string) => void;
const listeners = new Set<TokensListener>();

/** Called with the new access token whenever tokens are saved (sign-in or refresh). */
export function onTokensSaved(listener: TokensListener) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export async function getAccessToken() {
  return read(ACCESS_KEY);
}

export async function getRefreshToken() {
  return read(REFRESH_KEY);
}

export async function saveTokens({ accessToken, refreshToken }: SessionTokens) {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_KEY, accessToken),
    SecureStore.setItemAsync(REFRESH_KEY, refreshToken),
  ]);
  listeners.forEach((listener) => listener(accessToken));
}

export async function clearTokens() {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
  ]);
}

async function read(key: string) {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}
