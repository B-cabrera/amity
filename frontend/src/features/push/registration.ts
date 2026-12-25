import { api } from '@amity/validation';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { call } from '@/api/client';

// this launch's token, and the one the server has for the signed-in user
let knownToken: string | null = null;
let registeredToken: string | null = null;
let inFlight: Promise<void> | null = null;

/**
 * Gets this device's Expo push token and saves it for the signed-in user, once per launch unless
 * the token changes. Never throws: a token can't be had on the simulator, for one.
 */
export function registerPushToken() {
  inFlight ??= register().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function register() {
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    knownToken = token;
    if (token === registeredToken) return;

    await call(api.me.registerPushToken, {
      token,
      platform: Platform.OS === 'android' ? 'android' : 'ios',
    });
    registeredToken = token;
  } catch (error) {
    console.log('[push] could not register this device for notifications', error);
  }
}

/** Stops pushes to this device for the signed-in user. Best effort: never throws. */
export async function unregisterPushToken() {
  const token = knownToken;
  forgetPushToken();
  if (!token) return;

  try {
    await call(api.me.removePushToken, { token });
  } catch (error) {
    console.log('[push] could not remove this device token', error);
  }
}

/** The next signed-in user registers afresh. */
export function forgetPushToken() {
  knownToken = null;
  registeredToken = null;
}
