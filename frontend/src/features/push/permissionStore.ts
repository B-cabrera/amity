import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';

import { toPushPermission, type PushPermission } from './pushPermission';

// one copy for the whole app, so granting on one screen updates every reader
let current: PushPermission | null = null;
const listeners = new Set<() => void>();

function set(next: PushPermission) {
  if (next === current) return;
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Reads the permission again, e.g. after coming back from Settings. */
export async function refreshPushPermission() {
  try {
    set(toPushPermission(await Notifications.getPermissionsAsync()));
  } catch (error) {
    console.log('[push] could not read the notification permission', error);
  }
  return current;
}

/** Shows the iOS prompt while it still can; otherwise resolves with the permission as it is. */
export async function requestPushPermission() {
  try {
    set(toPushPermission(await Notifications.requestPermissionsAsync()));
  } catch (error) {
    console.log('[push] could not ask for the notification permission', error);
  }
  return current;
}

/** The notification permission, or `null` until it has been read. */
export function usePushPermission() {
  return useSyncExternalStore(subscribe, () => current);
}
