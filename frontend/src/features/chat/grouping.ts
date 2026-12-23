import type { ChatMessage } from './messageCache';

/** Messages from one sender this close together share a bubble group. Shorter than the timestamp gap, so a timestamp always starts a group. */
export const GROUP_GAP_MS = 5 * 60 * 1000;
/** A timestamp shows above a message this long after the one before it. */
export const TIMESTAMP_GAP_MS = 30 * 60 * 1000;

export type ChatRow = {
  message: ChatMessage;
  mine: boolean;
  /** Oldest in its group: shows the sender's name. */
  startsGroup: boolean;
  /** Newest in its group: shows the sender's photo and the rounded tail. */
  endsGroup: boolean;
  /** Shows a timestamp above this message. */
  showTime: boolean;
};

const time = (message: ChatMessage) => new Date(message.createdAt).getTime();

/** Messages a member wrote: their own bubbles. `system` and `prompt` messages have no sender. */
export const isMemberMessage = (message: ChatMessage) =>
  message.kind === 'user' || message.kind === 'intro';

/** Only plain messages merge; an intro always stands alone, with its sender's name and photo. */
function sameGroup(older: ChatMessage | undefined, newer: ChatMessage | undefined) {
  if (!older || !newer) return false;
  if (older.kind !== 'user' || newer.kind !== 'user') return false;
  return older.senderId === newer.senderId && time(newer) - time(older) <= GROUP_GAP_MS;
}

/** Takes messages newest first (the inverted list's order) and returns rows in the same order. */
export function groupMessages(messages: ChatMessage[], myId: string | undefined): ChatRow[] {
  return messages.map((message, i) => {
    const older = messages[i + 1];
    const newer = messages[i - 1];
    const showTime = !older || time(message) - time(older) > TIMESTAMP_GAP_MS;
    return {
      message,
      mine: isMemberMessage(message) && myId !== undefined && message.senderId === myId,
      startsGroup: !sameGroup(older, message),
      endsGroup: !sameGroup(message, newer),
      showTime,
    };
  });
}

/** "3:04 PM" today, "Tue 3:04 PM" this week, else "Dec 1, 3:04 PM". */
export function formatTimestamp(createdAt: string, now: Date = new Date()): string {
  const date = new Date(createdAt);
  const clock = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const DAY = 24 * 60 * 60 * 1000;

  if (date.getTime() >= startOfToday) return clock;
  if (date.getTime() >= startOfToday - 6 * DAY) {
    return `${date.toLocaleDateString(undefined, { weekday: 'short' })} ${clock}`;
  }
  return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${clock}`;
}
