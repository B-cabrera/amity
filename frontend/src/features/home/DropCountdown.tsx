import { View } from 'react-native';

import { Text } from '@/components/ui/text';

import { formatDropsIn, formatDropTime } from './countdown';
import { useCountdown } from './useCountdown';

type DropCountdownProps = {
  nextDropAt: string;
  /** Called when the drop time passes, to fetch what the drop made. */
  onElapsed: () => void;
};

export function DropCountdown({ nextDropAt, onElapsed }: DropCountdownProps) {
  const remaining = useCountdown(nextDropAt, onElapsed);

  return (
    <View className="gap-1" accessible accessibilityLiveRegion="polite">
      <Text variant="large">Your next pod drops {formatDropTime(nextDropAt)}</Text>
      <Text variant="muted">{formatDropsIn(remaining)}</Text>
    </View>
  );
}
