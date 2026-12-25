import { useState } from 'react';
import { View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

import { requestPushPermission } from './permissionStore';
import { saveReminderDismissedAt } from './reminderDismissal';

/**
 * Our own ask before the iOS prompt, shown once after onboarding. Either way it ends in Home;
 * a granted permission registers this device through `PushNotifications`, and anything else
 * snoozes Home's reminder like a dismissal would.
 */
export function NotificationsPrompt({ onDone }: { onDone: () => void }) {
  const [asking, setAsking] = useState(false);

  // they just answered, so Home's reminder waits its usual week before asking again
  const snoozeReminder = () => saveReminderDismissedAt(Date.now());

  const turnOn = async () => {
    setAsking(true);
    if ((await requestPushPermission()) !== 'granted') await snoozeReminder();
    onDone();
  };

  const notNow = async () => {
    setAsking(true);
    await snoozeReminder();
    onDone();
  };

  return (
    <FormScreen
      title="Don't miss your pod"
      description="We'll tell you when your pod drops and when your intro is due."
      footer={
        <View className="gap-3">
          <Button
            size="lg"
            disabled={asking}
            onPress={turnOn}
            accessibilityState={{ disabled: asking, busy: asking }}
          >
            <Text>Turn on notifications</Text>
          </Button>
          <Button variant="ghost" size="lg" disabled={asking} onPress={notNow}>
            <Text className="text-muted-foreground">Not now</Text>
          </Button>
        </View>
      }
    >
      {null}
    </FormScreen>
  );
}
