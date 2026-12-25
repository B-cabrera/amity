import '../global.css';

import { PortalHost } from '@rn-primitives/portal';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { useEffect, useState } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { setTransport } from '@/api/ApiError';
import { queryClient } from '@/api/queryClient';
import { AuthProvider } from '@/auth/AuthProvider';
import { useSessionRoute, type SessionRoute } from '@/auth/useSessionRoute';
import { installNotificationHandler } from '@/features/push/notificationHandler';
import { PushNotifications } from '@/features/push/PushNotifications';
import { NAV_THEME } from '@/lib/theme';
import { sampleData } from '@/sampleData/enabled';
import { sampleTransport } from '@/sampleData';

export const unstable_settings = { anchor: 'index' };

// a blocked screen is replaced in the same navigation; a <Redirect> rendered during it gets dropped
const REDIRECT_TO: Record<SessionRoute, string> = {
  loading: 'index',
  error: 'index',
  public: '(public)',
  onboarding: '(onboarding)',
  app: '(app)',
};

SplashScreen.preventAutoHideAsync();
installNotificationHandler();
if (sampleData) setTransport(sampleTransport);

export default function RootLayout() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <PushNotifications />
        <KeyboardProvider>
          <ThemeProvider value={NAV_THEME[scheme]}>
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <RootNavigator />
            <PortalHost />
          </ThemeProvider>
        </KeyboardProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const { route } = useSessionRoute();
  const [ready, setReady] = useState(false);

  if (!ready && route !== 'loading') setReady(true);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // only the first load waits behind the splash; later loads keep the navigator mounted and show in index
  if (!ready) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={route === 'public'} redirectTo={REDIRECT_TO[route]}>
        <Stack.Screen name="(public)" />
      </Stack.Protected>
      <Stack.Protected guard={route === 'onboarding'} redirectTo={REDIRECT_TO[route]}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={route === 'app'} redirectTo={REDIRECT_TO[route]}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
    </Stack>
  );
}
