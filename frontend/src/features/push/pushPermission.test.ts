import { describe, expect, it } from 'vitest';
import {
  REMINDER_SNOOZE_MS,
  shouldShowPermissionScreen,
  shouldShowReminder,
  toPushPermission,
} from './pushPermission';

describe('toPushPermission', () => {
  it('counts granted and iOS provisional delivery as granted', () => {
    expect(toPushPermission({ status: 'granted', granted: true, canAskAgain: true })).toBe(
      'granted',
    );
    const provisional = {
      status: 'undetermined',
      granted: false,
      canAskAgain: true,
      ios: { status: 3 },
    } as const;
    expect(toPushPermission(provisional)).toBe('granted');
  });

  it('is undetermined only while it can still be asked', () => {
    expect(toPushPermission({ status: 'undetermined', granted: false, canAskAgain: true })).toBe(
      'undetermined',
    );
    expect(toPushPermission({ status: 'undetermined', granted: false, canAskAgain: false })).toBe(
      'denied',
    );
    expect(toPushPermission({ status: 'denied', granted: false, canAskAgain: false })).toBe(
      'denied',
    );
  });
});

describe('shouldShowPermissionScreen', () => {
  it('shows right after onboarding while the permission is undecided', () => {
    expect(shouldShowPermissionScreen(true, 'undetermined')).toBe(true);
  });

  it('skips once the permission was decided, and outside onboarding', () => {
    expect(shouldShowPermissionScreen(true, 'granted')).toBe(false);
    expect(shouldShowPermissionScreen(true, 'denied')).toBe(false);
    expect(shouldShowPermissionScreen(false, 'undetermined')).toBe(false);
  });
});

describe('shouldShowReminder', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');

  it('shows when notifications are off and it was never dismissed', () => {
    expect(shouldShowReminder({ permission: 'undetermined', dismissedAt: null, now })).toBe(true);
    expect(shouldShowReminder({ permission: 'denied', dismissedAt: null, now })).toBe(true);
  });

  it('hides when granted or while the permission is still being read', () => {
    expect(shouldShowReminder({ permission: 'granted', dismissedAt: null, now })).toBe(false);
    expect(shouldShowReminder({ permission: null, dismissedAt: null, now })).toBe(false);
  });

  it('stays away for 7 days after a dismissal', () => {
    const justUnder = now - REMINDER_SNOOZE_MS + 1;
    expect(shouldShowReminder({ permission: 'denied', dismissedAt: justUnder, now })).toBe(false);
    const week = now - REMINDER_SNOOZE_MS;
    expect(shouldShowReminder({ permission: 'denied', dismissedAt: week, now })).toBe(true);
  });
});
