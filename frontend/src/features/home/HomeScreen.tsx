import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCatalogQuery } from '@/api/catalog';
import { useHomeQuery } from '@/api/home';
import { useProfileQuery } from '@/api/profile';
import { useAuth } from '@/auth/AuthProvider';
import { FormMessage } from '@/components/FormMessage';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { NotificationsReminder } from '@/features/push/NotificationsReminder';
import { sampleData } from '@/sampleData/enabled';
import { SampleDataMenu } from '@/sampleData/SampleDataMenu';

import { DropCountdown } from './DropCountdown';
import { EndedPodCard } from './EndedPodCard';
import { interestNames, selectHomeView } from './homeView';
import { PodCard } from './PodCard';

export function HomeScreen() {
  const { signOut } = useAuth();
  const profile = useProfileQuery();
  const home = useHomeQuery();
  const catalog = useCatalogQuery();
  const [refreshing, setRefreshing] = useState(false);

  const view = selectHomeView(profile, home);

  // a countdown that has run out asks again every so often; don't cancel a fetch already running
  const { refetch: refetchHomeQuery } = home;
  const refetchHome = useCallback(() => {
    void refetchHomeQuery({ cancelRefetch: false });
  }, [refetchHomeQuery]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([home.refetch(), profile.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const retry = () => {
    void profile.refetch();
    void home.refetch();
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow gap-6 p-6"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {profile.data?.firstName ? <Text variant="h3">Hi {profile.data.firstName}</Text> : null}

        <NotificationsReminder />

        {view.kind === 'loading' ? (
          <View className="items-center py-10" accessibilityLabel="Loading your home">
            <ActivityIndicator />
          </View>
        ) : null}

        {view.kind === 'error' ? (
          <View className="gap-3">
            <FormMessage message="We couldn't load your home. Check your connection and try again." />
            <Button
              variant="outline"
              onPress={retry}
              disabled={profile.isFetching || home.isFetching}
              accessibilityState={{ busy: profile.isFetching || home.isFetching }}
            >
              <Text>{profile.isFetching || home.isFetching ? 'Trying again…' : 'Try again'}</Text>
            </Button>
          </View>
        ) : null}

        {view.kind === 'waitlist' ? (
          <Text className="text-muted-foreground">
            {`Amity isn't in ${view.city} yet. We'll let you know when it is.`}
          </Text>
        ) : null}

        {view.kind === 'pod' && profile.data ? (
          <PodCard
            pod={view.pod}
            selfId={profile.data.id}
            interests={interestNames(view.pod.commonInterests, catalog.data)}
            onOpenChat={() =>
              router.push({
                pathname: '/chat/[conversationId]',
                params: { conversationId: view.pod.conversationId },
              })
            }
            onClosed={refetchHome}
          />
        ) : null}

        {view.kind === 'ended' ? (
          <View className="gap-6">
            <EndedPodCard
              lastPod={view.lastPod}
              onSeeReveal={() =>
                router.push({ pathname: '/reveal/[podId]', params: { podId: view.lastPod.id } })
              }
              onRefresh={refetchHome}
            />
            <DropCountdown nextDropAt={view.nextDropAt} onElapsed={refetchHome} />
          </View>
        ) : null}

        {view.kind === 'unmatched' ? (
          <View className="gap-6">
            <View className="gap-2">
              <Text variant="h4">We couldn&apos;t find your people this week</Text>
              <Text className="text-muted-foreground">We&apos;ll try again at the next drop.</Text>
            </View>
            <DropCountdown nextDropAt={view.nextDropAt} onElapsed={refetchHome} />
          </View>
        ) : null}

        {view.kind === 'waiting' ? (
          <DropCountdown nextDropAt={view.nextDropAt} onElapsed={refetchHome} />
        ) : null}

        {sampleData ? <SampleDataMenu /> : null}

        <View className="mt-auto items-center">
          <Button variant="ghost" size="sm" onPress={signOut} accessibilityHint="Signs you out">
            <Text className="text-muted-foreground">Log out</Text>
          </Button>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
