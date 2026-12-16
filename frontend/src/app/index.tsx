import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useSessionRoute } from '@/auth/useSessionRoute';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

const HOME = {
  public: '/welcome',
  onboarding: '/complete-profile',
  app: '/home',
} as const;

export default function Index() {
  const { route, profile } = useSessionRoute();

  if (route === 'loading') {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator />
      </View>
    );
  }

  if (route === 'error') {
    return <ProfileLoadError message={profile.error?.message} onRetry={() => profile.refetch()} />;
  }

  return <Redirect href={HOME[route]} />;
}

function ProfileLoadError({ message, onRetry }: { message?: string; onRetry: () => void }) {
  const { signOut } = useAuth();

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text variant="h3">{"Couldn't load your profile"}</Text>
      {message ? <Text className="text-center text-muted-foreground">{message}</Text> : null}
      <Button onPress={onRetry}>
        <Text>Try again</Text>
      </Button>
      <Button variant="ghost" onPress={signOut}>
        <Text>Log out</Text>
      </Button>
    </View>
  );
}
