import { pushDataSchema, type PushData } from '@amity/validation';
import type { Href } from 'expo-router';

/** A push's `data`, or `null` when it isn't one this app knows. */
export function parsePushData(data: unknown): PushData | null {
  const parsed = pushDataSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/** The screen a tapped push opens. The chat shows the intro gate itself while the intro is due. */
export function routeForPush(data: PushData): Href {
  switch (data.kind) {
    case 'pod_dropped':
    case 'intro_reminder':
    case 'chat_message':
    case 'daily_prompt':
      return {
        pathname: '/chat/[conversationId]',
        params: { conversationId: data.conversationId },
      };
    case 'reveal_ready':
      return { pathname: '/reveal/[podId]', params: { podId: data.podId } };
    case 'pod_dissolved':
      return '/home';
  }
}

/** The conversation a push opens, if it opens one. */
export function pushConversation(data: PushData): string | null {
  return 'conversationId' in data ? data.conversationId : null;
}

/** A chat push for the conversation already on screen would only repeat what the user sees. */
export function shouldPresentInForeground(
  data: PushData | null,
  openConversationId: string | null,
) {
  if (!data || openConversationId === null) return true;
  const inChat = data.kind === 'chat_message' || data.kind === 'daily_prompt';
  return !(inChat && data.conversationId === openConversationId);
}
