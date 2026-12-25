import { useState } from 'react';
import { View } from 'react-native';

import { HomeScreen } from '@/features/home/HomeScreen';
import { NotificationsPrompt } from '@/features/push/NotificationsPrompt';
import { usePushPermission } from '@/features/push/permissionStore';
import { clearJustOnboarded, wasJustOnboarded } from '@/features/push/postOnboarding';
import { shouldShowPermissionScreen } from '@/features/push/pushPermission';

export default function Home() {
  const permission = usePushPermission();
  const [justOnboarded, setJustOnboarded] = useState(wasJustOnboarded);

  const finishPrompt = () => {
    clearJustOnboarded();
    setJustOnboarded(false);
  };

  // right after onboarding, ask about notifications before Home
  if (justOnboarded && permission === null) return <View className="flex-1 bg-background" />;
  if (permission && shouldShowPermissionScreen(justOnboarded, permission)) {
    return <NotificationsPrompt onDone={finishPrompt} />;
  }
  return <HomeScreen />;
}
