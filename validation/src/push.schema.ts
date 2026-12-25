import { z } from 'zod';

/** What `getExpoPushTokenAsync` returns, e.g. `ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]`. */
export const EXPO_PUSH_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/;
export const PUSH_TOKEN_MAX = 200;

export const PUSH_PLATFORMS = ['ios', 'android'] as const;
export type PushPlatform = (typeof PUSH_PLATFORMS)[number];

const pushTokenSchema = z.string().max(PUSH_TOKEN_MAX).regex(EXPO_PUSH_TOKEN);

/** Saves this device's token for the caller. A token another account registered moves to the caller. */
export const registerPushTokenSchema = z.object({
  token: pushTokenSchema,
  platform: z.enum(PUSH_PLATFORMS),
});
export type RegisterPushTokenBody = z.infer<typeof registerPushTokenSchema>;

/** Stops pushes to this device, on log out or when permission is turned off. */
export const removePushTokenSchema = z.object({ token: pushTokenSchema });
export type RemovePushTokenBody = z.infer<typeof removePushTokenSchema>;

/**
 * The `data` every push carries, so a tap opens the right screen:
 * - `pod_dropped`, `intro_reminder`, `chat_message`, `daily_prompt`: the pod chat (the intro gate
 *   while the intro is due)
 * - `reveal_ready`: the reveal for `podId`
 * - `pod_dissolved`: Home
 */
export const PUSH_KINDS = [
  'pod_dropped',
  'intro_reminder',
  'pod_dissolved',
  'reveal_ready',
  'chat_message',
  'daily_prompt',
] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

const podChat = { podId: z.guid(), conversationId: z.guid() };

export const pushDataSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('pod_dropped'), ...podChat }),
  z.object({ kind: z.literal('intro_reminder'), ...podChat }),
  z.object({ kind: z.literal('chat_message'), ...podChat }),
  z.object({ kind: z.literal('daily_prompt'), ...podChat }),
  z.object({ kind: z.literal('reveal_ready'), podId: z.guid() }),
  z.object({ kind: z.literal('pod_dissolved'), podId: z.guid() }),
]);
export type PushData = z.infer<typeof pushDataSchema>;

/** Messages in a pod or group chat push at most once per chat per recipient in this window. */
export const CHAT_PUSH_COOLDOWN_MS = 10 * 60 * 1000;
/** The intro reminder goes out this long before the intro deadline, to members who haven't posted. */
export const INTRO_REMINDER_BEFORE_MS = 12 * 60 * 60 * 1000;
