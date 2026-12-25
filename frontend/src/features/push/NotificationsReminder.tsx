import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

import { requestPushPermission, usePushPermission } from './permissionStore';
import { shouldShowReminder } from './pushPermission';
import { getReminderDismissedAt, saveReminderDismissedAt } from './reminderDismissal';

/** A quiet nudge on Home while notifications are off. The permission refreshes on foreground. */
export function NotificationsReminder() {
  const permission = usePushPermission();
  // undefined until the stored dismissal has been read, so the card doesn't flash
  const [dismissal, setDismissal] = useState<{ at: number | null; checkedAt: number }>();

  useEffect(() => {
    let active = true;
    void getReminderDismissedAt().then((at) => {
      if (active) setDismissal({ at, checkedAt: Date.now() });
    });
    return () => {
      active = false;
    };
  }, []);

  if (!dismissal) return null;
  const { at: dismissedAt, checkedAt: now } = dismissal;
  if (!shouldShowReminder({ permission, dismissedAt, now })) return null;

  const turnOn = () => {
    if (permission === 'denied') void Linking.openSettings();
    else void requestPushPermission();
  };

  const dismiss = () => {
    const at = Date.now();
    setDismissal({ at, checkedAt: at });
    void saveReminderDismissedAt(at);
  };

  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-4">
      <Text className="text-card-foreground">
        Turn on notifications so you don&apos;t miss your pod.
      </Text>
      <View className="flex-row gap-2">
        <Button
          variant="outline"
          size="sm"
          onPress={turnOn}
          accessibilityHint={permission === 'denied' ? 'Opens Settings' : undefined}
        >
          <Text>{permission === 'denied' ? 'Open Settings' : 'Turn on'}</Text>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onPress={dismiss}
          accessibilityHint="Hides this for a week"
        >
          <Text className="text-muted-foreground">Not now</Text>
        </Button>
      </View>
    </View>
  );
}
