/** Where notification permission stands, folded down to what the app acts on. */
export type PushPermission = 'granted' | 'denied' | 'undetermined';

/** The parts of expo-notifications' `NotificationPermissionsStatus` this needs. */
export type PermissionStatusInput = {
  status: 'granted' | 'denied' | 'undetermined';
  granted: boolean;
  canAskAgain: boolean;
  ios?: { status: number };
};

// IosAuthorizationStatus.PROVISIONAL and .EPHEMERAL: notifications arrive, just quietly
const IOS_DELIVERS = new Set([3, 4]);

export function toPushPermission(input: PermissionStatusInput): PushPermission {
  if (input.granted || (input.ios && IOS_DELIVERS.has(input.ios.status))) return 'granted';
  // iOS asks once; after that only Settings can change it
  return input.status === 'undetermined' && input.canAskAgain ? 'undetermined' : 'denied';
}

/** The ask after onboarding only makes sense while iOS can still show its prompt. */
export function shouldShowPermissionScreen(justOnboarded: boolean, permission: PushPermission) {
  return justOnboarded && permission === 'undetermined';
}

/** A dismissed Home reminder stays away this long. */
export const REMINDER_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export function shouldShowReminder({
  permission,
  dismissedAt,
  now,
}: {
  /** `null` while the permission hasn't been read yet. */
  permission: PushPermission | null;
  dismissedAt: number | null;
  now: number;
}) {
  if (permission === null || permission === 'granted') return false;
  return dismissedAt === null || now - dismissedAt >= REMINDER_SNOOZE_MS;
}
