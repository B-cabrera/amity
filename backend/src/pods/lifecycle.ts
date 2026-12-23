/**
 * The pod lifecycle job: ends pods that are due (dissolve or close, then the reveal) and posts
 * daily prompts. Isolated from Express like the drop job, so a cron runner can call runLifecycle
 * every few minutes; every step is idempotent. Writes use the admin connection (no RLS).
 */
import { and, eq, gt, inArray, isNull, lte, sql } from 'drizzle-orm';
import { INTRO_REMINDER_BEFORE_MS } from '@amity/validation';
import { admin, type Database, type Transaction } from '../db/index.ts';
import { messages, podMembers, pods, users } from '../db/schema.ts';
import { dailyPromptPush, introReminderPush } from '../push/events.ts';
import { sendPushes, type Push, type SendPushes } from '../push/send.ts';
import { dailyPromptFor } from './dailyPrompts.ts';
import { endDuePods, type Db, type EndedPod } from './end.ts';

/** Transaction-scoped advisory lock key, distinct from the drop job's, so overlapping runs skip. */
export const LIFECYCLE_JOB_LOCK = 4_242_002;

export interface PlannedPrompt {
  podId: string;
  conversationId: string;
  body: string;
  /** Who hears about it: members who posted an intro and haven't left. */
  recipientIds: string[];
}

export type LifecycleOutcome =
  { status: 'skipped' } | { status: 'completed'; ended: EndedPod[]; prompts: PlannedPrompt[] };

/** Today's prompt for every active pod that is due one at `now`, skipping pods in `skip`. */
export async function planDailyPrompts(
  db: Db,
  now: Date,
  skip: ReadonlySet<string> = new Set(),
): Promise<PlannedPrompt[]> {
  const open = (
    await db
      .select({
        id: pods.id,
        conversationId: pods.conversationId,
        createdAt: pods.createdAt,
        closesAt: pods.closesAt,
      })
      .from(pods)
      .where(and(eq(pods.status, 'active'), gt(pods.closesAt, now)))
  ).filter((pod) => !skip.has(pod.id));
  if (open.length === 0) return [];

  const [members, posted] = await Promise.all([
    db
      .select({
        podId: podMembers.podId,
        userId: podMembers.userId,
        introPostedAt: podMembers.introPostedAt,
        energy: users.energy,
      })
      .from(podMembers)
      .innerJoin(users, eq(users.id, podMembers.userId))
      .where(
        and(
          inArray(
            podMembers.podId,
            open.map((p) => p.id),
          ),
          isNull(podMembers.leftAt),
        ),
      ),
    db
      .select({
        conversationId: messages.conversationId,
        body: messages.body,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(
        and(
          inArray(
            messages.conversationId,
            open.map((p) => p.conversationId),
          ),
          eq(messages.kind, 'prompt'),
        ),
      ),
  ]);
  const energies = Map.groupBy(members, (m) => m.podId);
  const postedIn = Map.groupBy(posted, (m) => m.conversationId);

  return open.flatMap((pod) => {
    const podRows = energies.get(pod.id) ?? [];
    const body = dailyPromptFor(
      {
        ...pod,
        energies: podRows.map((m) => m.energy),
        posted: postedIn.get(pod.conversationId) ?? [],
      },
      now,
    );
    const recipientIds = podRows.filter((m) => m.introPostedAt !== null).map((m) => m.userId);
    return body ? [{ podId: pod.id, conversationId: pod.conversationId, body, recipientIds }] : [];
  });
}

/**
 * Claims the intro reminder of every active pod whose intro deadline is under
 * INTRO_REMINDER_BEFORE_MS away, and returns the reminders for members who haven't posted. The
 * claim is one conditional update, so each pod is reminded once however many runs overlap.
 */
export async function claimIntroReminders(db: Db, now: Date): Promise<Push[]> {
  const claimed = await db
    .update(pods)
    .set({ introRemindedAt: now })
    .where(
      and(
        eq(pods.status, 'active'),
        isNull(pods.introRemindedAt),
        gt(pods.introDeadline, now),
        lte(pods.introDeadline, new Date(now.getTime() + INTRO_REMINDER_BEFORE_MS)),
      ),
    )
    .returning({ podId: pods.id, conversationId: pods.conversationId });
  if (claimed.length === 0) return [];

  const due = await db
    .select({ podId: podMembers.podId, userId: podMembers.userId })
    .from(podMembers)
    .where(
      and(
        inArray(
          podMembers.podId,
          claimed.map((p) => p.podId),
        ),
        isNull(podMembers.introPostedAt),
        isNull(podMembers.leftAt),
      ),
    );
  const byPod = Map.groupBy(due, (m) => m.podId);
  return claimed.flatMap((pod) => {
    const userIds = (byPod.get(pod.podId) ?? []).map((m) => m.userId);
    return userIds.length > 0 ? [introReminderPush(pod, userIds)] : [];
  });
}

export interface LifecycleOptions {
  dryRun?: boolean;
  /** Sends the run's pushes once its transaction commits. A dry run sends none. */
  send?: SendPushes;
}

/**
 * Job entry: one transaction under the lifecycle lock, then the pushes for what it did. A dry run
 * uses a read-only transaction and reports what it would do without locking, writing or pushing.
 */
export async function runLifecycle(
  now: Date,
  db: Pick<Database, 'transaction'> = admin,
  { dryRun = false, send = sendPushes }: LifecycleOptions = {},
): Promise<LifecycleOutcome> {
  const pushes: Push[] = [];
  const outcome = await db.transaction(async (tx: Transaction): Promise<LifecycleOutcome> => {
    if (dryRun) {
      await tx.execute(sql`set transaction read only`);
    } else {
      const [lock] = (await tx.execute(
        sql`select pg_try_advisory_xact_lock(${LIFECYCLE_JOB_LOCK}) as locked`,
      )) as unknown as { locked: boolean }[];
      if (!lock?.locked) return { status: 'skipped' };
    }

    const ended = await endDuePods(tx, now, now, { dryRun, pushes });
    // a dry run doesn't write, so pods it would end still read as active
    const prompts = await planDailyPrompts(tx, now, new Set(ended.map((e) => e.podId)));
    if (!dryRun && prompts.length > 0) {
      await tx.insert(messages).values(
        // created_at is the job's clock, which the next run's once-a-day check compares against
        prompts.map((p) => ({
          conversationId: p.conversationId,
          kind: 'prompt' as const,
          body: p.body,
          createdAt: now,
        })),
      );
      pushes.push(...prompts.map((p) => dailyPromptPush({ ...p, prompt: p.body }, p.recipientIds)));
    }
    if (!dryRun) pushes.push(...(await claimIntroReminders(tx, now)));
    return { status: 'completed', ended, prompts };
  });
  // after the commit: a rolled-back run pushes nothing
  if (!dryRun && pushes.length > 0) await send(pushes);
  return outcome;
}
