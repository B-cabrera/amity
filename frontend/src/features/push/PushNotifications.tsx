import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { queryKeys } from '@/api/queryKeys';
import { useAuth } from '@/auth/AuthProvider';

import { refreshPushPermission, usePushPermission } from './permissionStore';
import { registerPushToken } from './registration';

/** Keeps the permission fresh, registers this device while signed in and refreshes Home on a push. */
export function PushNotifications() {
  const { status } = useAuth();
  const permission = usePushPermission();
  const queryClient = useQueryClient();

  useEffect(() => {
    void refreshPushPermission();
    // the permission can change in Settings while the app is in the background
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPushPermission();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (status !== 'signedIn' || permission !== 'granted') return;
    void registerPushToken();
    const subscription = Notifications.addPushTokenListener(() => void registerPushToken());
    return () => subscription.remove();
  }, [status, permission]);

  useEffect(() => {
    // any push can mean the pod changed
    const subscription = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.me.home });
    });
    return () => subscription.remove();
  }, [queryClient]);

  return null;
}
