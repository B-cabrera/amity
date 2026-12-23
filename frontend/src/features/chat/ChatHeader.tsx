import type { Pod } from '@amity/validation';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { MemberPhoto } from './MemberPhoto';

type ChatHeaderProps = {
  pod: Pod | undefined;
  /** Shown at the right, e.g. the pod menu. */
  actions?: ReactNode;
};

export function ChatHeader({ pod, actions }: ChatHeaderProps) {
  return (
    <View className="flex-row items-center gap-3 border-b border-border px-3 pb-3 pt-1">
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}
        className="px-1"
      >
        <Text className="text-3xl leading-8 text-primary">‹</Text>
      </Pressable>
      <View className="flex-1 gap-1">
        {pod ? (
          <View className="flex-row">
            {pod.members.map((member, i) => (
              <MemberPhoto
                key={member.id}
                member={member}
                className={
                  i === 0
                    ? 'size-7 border-2 border-background'
                    : '-ml-2 size-7 border-2 border-background'
                }
              />
            ))}
          </View>
        ) : null}
        <Text className="text-sm font-semibold" numberOfLines={2}>
          {pod?.headline ?? 'Your pod'}
        </Text>
      </View>
      {actions}
    </View>
  );
}
