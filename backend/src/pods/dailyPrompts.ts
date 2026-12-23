/**
 * Daily icebreakers the lifecycle job posts in each active pod's chat: one a Pacific calendar day,
 * from the day after the pod formed until it closes, never repeating within a pod.
 */
import { atLocalHour, localDay } from '../drops/schedule.ts';
import type { Energy } from '../matching/types.ts';
import { hashSeed } from './seed.ts';

/** Local hour (Pacific) after which the day's prompt goes out. */
export const DAILY_PROMPT_HOUR = 10;

export const DAILY_PROMPTS = [
  "What's the best thing you ate this week?",
  "What's a hidden gem around here more people should know about?",
  "What's on your calendar this weekend?",
  "What's a skill you'd love to learn this year?",
  "What's the last thing that made you laugh out loud?",
  "What's your ideal way to spend a rainy day?",
  "What's a show, book or podcast you'd recommend right now?",
  "What's something you're looking forward to this month?",
  'Coffee shop, park or couch: where do you recharge?',
  "What's a hobby you picked up and then dropped?",
  "What's the best trip you've ever taken?",
  "What's an unpopular opinion you'll defend?",
  "What's a song you've had on repeat lately?",
  "What's something small that made your week better?",
  "What's a local spot you'd take a visiting friend to?",
  "What's a group activity you'd be up for trying together?",
  'What did you want to be when you grew up?',
  "What's the most useful thing you own?",
  "What's a food you could eat every day?",
  'If you had a free day tomorrow, how would you spend it?',
] as const;

/** Easier, low-effort prompts for pods where most members warm up slowly. */
export const EASY_DAILY_PROMPTS = [
  'Drop a photo of your weekend.',
  'Pineapple on pizza: yes or no?',
  'Morning person or night owl?',
  'Share a photo of something that made you smile today.',
  'Cats, dogs or neither?',
  "What's your go-to coffee or tea order?",
  'Beach or mountains?',
  'Drop a photo of your favorite snack.',
  "What's the last thing you watched?",
  'Sweet or savory breakfast?',
  'Share a photo of your view right now.',
  "What's your comfort food?",
] as const;

/** Most (more than half) of the remaining members warm up slowly. */
export function prefersEasyPrompts(energies: readonly (Energy | null)[]): boolean {
  return energies.filter((e) => e === 'warm_up').length * 2 > energies.length;
}

export interface PodForPrompts {
  id: string;
  /** When the pod formed. */
  createdAt: Date;
  closesAt: Date;
  /** Energy of each member who hasn't left. */
  energies: (Energy | null)[];
  /** Daily prompts already posted in the pod. */
  posted: { body: string; createdAt: Date }[];
}

/**
 * Whether today's prompt is due at `now`: past today's prompt hour, today is after the day the pod
 * formed, today's prompt time is before the pod closes, and none was posted since today's prompt
 * time. A missed day is skipped, not made up.
 */
export function dailyPromptDue(
  pod: Pick<PodForPrompts, 'createdAt' | 'closesAt' | 'posted'>,
  now: Date,
): boolean {
  const slot = atLocalHour(now, DAILY_PROMPT_HOUR);
  if (now < slot || slot >= pod.closesAt) return false;
  if (localDay(now) <= localDay(pod.createdAt)) return false;
  return !pod.posted.some((p) => p.createdAt >= slot);
}

/**
 * The next prompt for a pod: walks its list from a pod-specific starting point and takes the first
 * one not yet posted there. null when the list is used up.
 */
export function nextDailyPrompt(pod: Pick<PodForPrompts, 'id' | 'energies' | 'posted'>) {
  const list: readonly string[] = prefersEasyPrompts(pod.energies)
    ? EASY_DAILY_PROMPTS
    : DAILY_PROMPTS;
  const used = new Set(pod.posted.map((p) => p.body));
  const start = hashSeed(pod.id) % list.length;
  for (let i = 0; i < list.length; i++) {
    const prompt = list[(start + i) % list.length];
    if (!used.has(prompt)) return prompt;
  }
  return null;
}

/** The prompt to post in a pod at `now`, or null if none is due. */
export function dailyPromptFor(pod: PodForPrompts, now: Date): string | null {
  return dailyPromptDue(pod, now) ? nextDailyPrompt(pod) : null;
}
