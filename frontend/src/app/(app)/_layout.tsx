import { Stack } from 'expo-router';

import { usePushTapRouting } from '@/features/push/usePushTapRouting';

export const unstable_settings = { anchor: 'home' };

export default function Layout() {
  // only the signed-in app mounts this, so a tapped push never opens over sign-in or onboarding
  usePushTapRouting();

  return <Stack screenOptions={{ headerShown: false }} />;
}
