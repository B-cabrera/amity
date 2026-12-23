import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { getOpenConversation } from './openConversation';
import { parsePushData, pushConversation, routeForPush } from './pushRouting';

// a response can come back from the hook again, e.g. when this layout remounts after logging in again
const handled = new Set<string>();

/**
 * Opens the screen for a tapped push, including the tap that launched the app. Mounted by the
 * signed-in app's layout, so it never routes on top of sign-in or onboarding.
 */
export function usePushTapRouting() {
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;

    const id = response.notification.request.identifier;
    if (handled.has(id)) return;
    handled.add(id);
    Notifications.clearLastNotificationResponse();

    const data = parsePushData(response.notification.request.content.data);
    if (!data) return;
    // already there
    const conversationId = pushConversation(data);
    if (conversationId && conversationId === getOpenConversation()) return;

    const href = routeForPush(data);
    if (href === '/home') router.dismissTo(href);
    else router.push(href);
  }, [response]);
}
