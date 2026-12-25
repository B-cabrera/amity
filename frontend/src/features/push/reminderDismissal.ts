import * as SecureStore from 'expo-secure-store';

const KEY = 'amity.pushReminderDismissedAt';

/** When the Home notifications reminder was last dismissed, or `null`. */
export async function getReminderDismissedAt() {
  try {
    const value = await SecureStore.getItemAsync(KEY);
    const time = value === null ? NaN : Number(value);
    return Number.isFinite(time) ? time : null;
  } catch {
    return null;
  }
}

export async function saveReminderDismissedAt(time: number) {
  try {
    await SecureStore.setItemAsync(KEY, String(time));
  } catch (error) {
    console.log('[push] could not remember the reminder dismissal', error);
  }
}
