import * as Notifications from 'expo-notifications';

import { getOpenConversation } from './openConversation';
import { parsePushData, shouldPresentInForeground } from './pushRouting';

/** How a push that arrives while the app is open is shown. Call once, at startup. */
export function installNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = parsePushData(notification.request.content.data);
      const show = shouldPresentInForeground(data, getOpenConversation());
      return {
        shouldShowBanner: show,
        shouldShowList: show,
        shouldPlaySound: show,
        shouldSetBadge: false,
      };
    },
  });
}
