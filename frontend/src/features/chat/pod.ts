import {
  ErrorCode,
  PICKS_MAX,
  type HomeResponse,
  type Pod,
  type PodMember,
} from '@amity/validation';

import { ApiError } from '@/api/ApiError';

/** A pod needs this many intros by its intro deadline, or it dissolves. */
export const INTROS_TO_STAY = 2;

/**
 * What the chat route shows:
 * - `loading` until the home query answers
 * - `gate` while the caller hasn't posted their intro (the chat is locked for them)
 * - `chat` for an active pod they've unlocked
 * - `ended` once the conversation's pod is no longer the active one: read-only
 */
export type ChatAccess =
  | { state: 'loading' }
  | { state: 'gate'; pod: Pod }
  | { state: 'chat'; pod: Pod }
  | { state: 'ended' };

type ChatAccessInput = {
  home: HomeResponse | undefined;
  conversationId: string;
  /** The messages query failed with `intro_required`. */
  introRequired: boolean;
  /** A send was refused because the pod is over. */
  endedLocally: boolean;
  now: number;
};

export function chatAccess({
  home,
  conversationId,
  introRequired,
  endedLocally,
  now,
}: ChatAccessInput): ChatAccess {
  if (!home) return { state: 'loading' };
  const pod = home.pod?.conversationId === conversationId ? home.pod : null;
  if (!pod || endedLocally || new Date(pod.closesAt).getTime() <= now) return { state: 'ended' };
  if (!pod.introPosted || introRequired) return { state: 'gate', pod };
  return { state: 'chat', pod };
}

/** The API's answer to a pod member who hasn't posted their intro yet. */
export const isIntroRequired = (error: unknown) =>
  error instanceof ApiError && error.code === ErrorCode.IntroRequired;

/** A send refused because the pod is over. */
export const isPodEnded = (error: unknown) => error instanceof ApiError && error.status === 409;

/** The other members, those who can be picked (they posted an intro) first. */
export function pickCandidates(members: PodMember[], myId: string | undefined) {
  const others = members.filter((m) => m.id !== myId);
  return [...others.filter((m) => m.introPosted), ...others.filter((m) => !m.introPosted)];
}

/** The caller's picks, minus anyone who can't be picked anymore (they left the pod). */
export function currentPicks(pod: Pod, myId: string | undefined): string[] {
  const pickable = new Set(
    pickCandidates(pod.members, myId)
      .filter((m) => m.introPosted)
      .map((m) => m.id),
  );
  return pod.picks.filter((id) => pickable.has(id));
}

/** Adds or removes a pick; null when adding would go past the limit. */
export function togglePick(picks: string[], userId: string, max = PICKS_MAX): string[] | null {
  if (picks.includes(userId)) return picks.filter((id) => id !== userId);
  if (picks.length >= max) return null;
  return [...picks, userId];
}

export const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

export const introCount = (members: PodMember[]) => members.filter((m) => m.introPosted).length;

/** Applies `update` to the home cache's pod when it's still the pod `podId`. */
export function updatePod(
  home: HomeResponse | undefined,
  podId: string,
  update: (pod: Pod) => Pod,
): HomeResponse | undefined {
  if (!home?.pod || home.pod.id !== podId) return home;
  return { ...home, pod: update(home.pod) };
}

/** The intro being posted. A retry of the same text keeps its clientId, so the server saves it once. */
export type IntroAttempt = { body: string; clientId: string };

export function nextIntroAttempt(
  previous: IntroAttempt | null,
  text: string,
  newId: () => string,
): IntroAttempt {
  const body = text.trim();
  return previous?.body === body ? previous : { body, clientId: newId() };
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** "Thursday 7 PM", "today 7 PM" or "tomorrow 7:30 PM", in the device's time zone. */
export function formatDeadline(deadline: string, now: Date = new Date()) {
  const date = new Date(deadline);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((startOfDay.getTime() - startOfToday.getTime()) / DAY_MS);
  const day =
    days === 0
      ? 'today'
      : days === 1
        ? 'tomorrow'
        : new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(date);

  const minutes = date.getMinutes();
  const hour = date.getHours() % 12 || 12;
  const time = `${hour}${minutes === 0 ? '' : `:${String(minutes).padStart(2, '0')}`} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
  return `${day} ${time}`;
}

/** "2d 4h left", "3h 10m left", "12m left"; null once the deadline has passed. */
export function formatTimeLeft(deadline: string, now: number): string | null {
  const ms = new Date(deadline).getTime() - now;
  if (ms <= 0) return null;
  if (ms < MINUTE_MS) return 'less than a minute left';
  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((ms % HOUR_MS) / MINUTE_MS);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}
