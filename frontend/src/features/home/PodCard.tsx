import type { Pod } from '@amity/validation';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ProfilePhoto } from '@/features/profile/ProfilePhoto';

import { formatClosesIn } from './countdown';
import { initial, podFaces } from './homeView';
import { useCountdown } from './useCountdown';

type PodCardProps = {
  pod: Pod;
  /** The signed-in user's id, to label their own face "You". */
  selfId: string;
  /** Names for `pod.commonInterests`, in the same order. */
  interests: string[];
  onOpenChat: () => void;
  /** Called when the pod closes, to fetch what comes next. */
  onClosed: () => void;
};

export function PodCard({ pod, selfId, interests, onOpenChat, onClosed }: PodCardProps) {
  const remaining = useCountdown(pod.closesAt, onClosed);

  return (
    <View className="gap-5 rounded-2xl border border-border bg-card p-5">
      <View className="gap-3">
        <Text variant="h4" className="text-card-foreground">
          {pod.headline}
        </Text>
        {interests.length > 0 ? (
          <View
            className="flex-row flex-wrap gap-2"
            accessibilityLabel={`You share ${interests.join(', ')}`}
          >
            {interests.map((name) => (
              <View key={name} className="rounded-full bg-secondary px-3 py-1">
                <Text className="text-sm text-secondary-foreground">{name}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View className="flex-row flex-wrap gap-4">
        {podFaces(pod.members, selfId).map(({ member, label }) => (
          <View key={member.id} className="w-16 items-center gap-1.5">
            <ProfilePhoto
              className="size-16"
              uri={member.avatar?.url}
              cacheKey={member.avatar?.cacheKey}
              alt={`${member.firstName}'s photo`}
              fallback={
                <Text className="text-xl text-muted-foreground">{initial(member.firstName)}</Text>
              }
            />
            <Text className="text-sm" numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>

      <View className="gap-3">
        <Text variant="muted" accessibilityLiveRegion="polite">
          {formatClosesIn(remaining)}
        </Text>
        <Button size="lg" onPress={onOpenChat} accessibilityHint="Opens your pod's chat">
          <Text>Open chat</Text>
        </Button>
      </View>
    </View>
  );
}
