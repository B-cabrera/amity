/** Pod lifecycle rules (SCOPE 3.3). The lifecycle job and the endpoints share them. */

/** A pod with fewer than MIN_INTROS intros this long after it formed dissolves. */
export const INTRO_WINDOW_MS = 48 * 60 * 60 * 1000;
export const MIN_INTROS = 2;
/** A pod with fewer members than this (after leaves) dissolves. */
export const MIN_MEMBERS = 3;

/**
 * INTRO_WINDOW_MS after the pod formed, but never after it closes: a pod formed close to its close
 * time (an off-schedule drop) would otherwise ask for intros past its end.
 */
export const introDeadlineFor = (formedAt: Date, closesAt: Date) =>
  new Date(Math.min(formedAt.getTime() + INTRO_WINDOW_MS, closesAt.getTime()));

export type PodEnding =
  { status: 'closed' } | { status: 'dissolved'; reason: 'few_intros' | 'too_few_members' };

/** What the ending rules read about a pod. */
export interface PodForEnding {
  introDeadline: Date;
  closesAt: Date;
  members: { introPostedAt: Date | null; leftAt: Date | null }[];
}

/**
 * Whether an active pod ends at `at`, and how. Dissolving wins over closing: a pod that reached its
 * close time with too few members or intros is reported as dissolved.
 */
export function podEnding(pod: PodForEnding, at: Date): PodEnding | null {
  const remaining = pod.members.filter((m) => m.leftAt === null);
  if (remaining.length < MIN_MEMBERS) return { status: 'dissolved', reason: 'too_few_members' };
  const intros = remaining.filter((m) => m.introPostedAt !== null).length;
  if (pod.introDeadline <= at && intros < MIN_INTROS) {
    return { status: 'dissolved', reason: 'few_intros' };
  }
  if (pod.closesAt <= at) return { status: 'closed' };
  return null;
}

/** Members who take part in the reveal: they posted an intro and didn't leave. */
export function revealEligible<
  M extends { userId: string; introPostedAt: Date | null; leftAt: Date | null },
>(members: M[]): string[] {
  return members.filter((m) => m.introPostedAt !== null && m.leftAt === null).map((m) => m.userId);
}
