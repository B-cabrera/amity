import { router } from 'expo-router';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useHomeQuery } from '@/api/home';
import { useProfileQuery } from '@/api/profile';
import { useRevealQuery, useSaveCheckin } from '@/api/reveal';
import { FormMessage } from '@/components/FormMessage';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

import { CheckinStep } from './CheckinStep';
import { RevealResult } from './RevealResult';
import { revealQueryState, revealStep } from './revealView';

const goHome = () => router.replace('/home');

export function RevealScreen({ podId }: { podId: string }) {
  const reveal = useRevealQuery(podId);
  const profile = useProfileQuery();
  const home = useHomeQuery();
  const saveCheckin = useSaveCheckin(podId);

  const state = revealQueryState(reveal);
  const selfId = profile.data?.id;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <ScrollView className="flex-1" contentContainerClassName="grow gap-6 p-6">
        {state === 'loading' || (state === 'ready' && !selfId) ? (
          <View className="items-center py-10" accessibilityLabel="Loading your reveal">
            <ActivityIndicator />
          </View>
        ) : null}

        {state === 'unavailable' ? (
          <View className="gap-2">
            <Text variant="h4">Your reveal isn&apos;t available</Text>
            <Text className="text-muted-foreground">
              There&apos;s nothing to show for this pod right now.
            </Text>
          </View>
        ) : null}

        {state === 'error' ? (
          <View className="gap-3">
            <FormMessage message="We couldn't load your reveal. Check your connection and try again." />
            <Button
              variant="outline"
              onPress={() => void reveal.refetch()}
              disabled={reveal.isFetching}
              accessibilityState={{ busy: reveal.isFetching }}
            >
              <Text>{reveal.isFetching ? 'Trying again…' : 'Try again'}</Text>
            </Button>
          </View>
        ) : null}

        {state === 'ready' && reveal.data && selfId ? (
          revealStep(reveal.data) === 'checkin' ? (
            <CheckinStep
              onAnswer={(answer) => saveCheckin.mutate(answer)}
              saving={saveCheckin.isPending}
              error={saveCheckin.isError ? "We couldn't save your answer. Please try again." : null}
            />
          ) : (
            <RevealResult reveal={reveal.data} selfId={selfId} nextDropAt={home.data?.nextDropAt} />
          )
        ) : null}

        <View className="mt-auto">
          <Button variant="outline" size="lg" onPress={goHome}>
            <Text>Back to Home</Text>
          </Button>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
