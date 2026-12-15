import '../global.css';

import { PortalHost } from '@rn-primitives/portal';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { useEffect } from 'react';
import { View } from 'react-native';

import { queryClient } from '@/api/queryClient';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { useSessionRoute } from '@/auth/useSessionRoute';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { NAV_THEME } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider value={NAV_THEME[scheme]}>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <RootNavigator />
          <PortalHost />
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const { route, profile } = useSessionRoute();

  useEffect(() => {
    if (route !== 'loading') SplashScreen.hideAsync();
  }, [route]);

  if (route === 'loading') return null;
  if (route === 'error')
    return <ProfileLoadError message={profile.error?.message} onRetry={() => profile.refetch()} />;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={route === 'public'}>
        <Stack.Screen name="(public)" />
      </Stack.Protected>
      <Stack.Protected guard={route === 'onboarding'}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={route === 'app'}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
    </Stack>
  );
}

function ProfileLoadError({ message, onRetry }: { message?: string; onRetry: () => void }) {
  const { signOut } = useAuth();

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text variant="h3">Couldn't load your profile</Text>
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
