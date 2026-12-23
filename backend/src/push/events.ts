/** What each push says. Recipients are worked out where the event happens. */
import type { DissolveReason } from '@amity/validation';
import type { Push } from './send.ts';

interface PodChat {
  podId: string;
  conversationId: string;
}

/** Chat pushes show this much of the message. */
export const CHAT_PREVIEW_MAX = 120;

export const podDroppedPush = (pod: PodChat & { headline: string }, userIds: string[]): Push => ({
  userIds,
  title: 'Your pod is here',
  body: pod.headline,
  data: { kind: 'pod_dropped', podId: pod.podId, conversationId: pod.conversationId },
});

export const introReminderPush = (pod: PodChat, userIds: string[]): Push => ({
  userIds,
  title: 'Your intro is due soon',
  body: 'Post it so your pod stays together.',
  data: { kind: 'intro_reminder', podId: pod.podId, conversationId: pod.conversationId },
});

const DISSOLVED_BODY: Record<DissolveReason, string> = {
  few_intros: 'Not enough intros came in this time, so the pod has wrapped up early.',
  too_few_members: 'The group got too small this time, so the pod has wrapped up early.',
};

export const podDissolvedPush = (
  podId: string,
  reason: DissolveReason,
  userIds: string[],
): Push => ({
  userIds,
  title: 'Your pod has ended',
  body: DISSOLVED_BODY[reason],
  data: { kind: 'pod_dissolved', podId },
});

export const revealReadyPush = (podId: string, userIds: string[]): Push => ({
  userIds,
  title: 'See who you connected with',
  body: 'Your pod has closed and your reveal is ready.',
  data: { kind: 'reveal_ready', podId },
});

export const dailyPromptPush = (pod: PodChat & { prompt: string }, userIds: string[]): Push => ({
  userIds,
  title: 'Today’s prompt',
  body: pod.prompt,
  data: { kind: 'daily_prompt', podId: pod.podId, conversationId: pod.conversationId },
});

/** Cuts text to `max` characters (not splitting an emoji), ending in "…" when cut. */
export function preview(text: string, max = CHAT_PREVIEW_MAX): string {
  const chars = Array.from(text.trim());
  if (chars.length <= max) return chars.join('');
  return `${chars
    .slice(0, max - 1)
    .join('')
    .trimEnd()}…`;
}

export const chatMessagePush = (
  pod: PodChat & { senderName: string; text: string },
  userIds: string[],
): Push => ({
  userIds,
  title: pod.senderName,
  body: preview(pod.text),
  data: { kind: 'chat_message', podId: pod.podId, conversationId: pod.conversationId },
});
