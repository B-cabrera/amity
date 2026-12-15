import * as SecureStore from 'expo-secure-store';

export type SessionTokens = { accessToken: string; refreshToken: string };

const ACCESS_KEY = 'amity.accessToken';
const REFRESH_KEY = 'amity.refreshToken';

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
