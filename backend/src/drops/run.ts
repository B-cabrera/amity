/**
 * The drop job. Isolated from Express so a cron runner can call runDueDrops on its own. Writes use
 * the admin connection (no RLS).
 */
import { and, asc, desc, eq, isNull, lte, sql } from 'drizzle-orm';
import { admin, type Database, type Transaction } from '../db/index.ts';
import {
  conversationMembers,
  conversations,
  dropEntries,
  drops,
  interestCategories,
  interests,
  podInterests,
  podMembers,
  pods,
  traits,
  users,
  userInterests,
  userTraits,
} from '../db/schema.ts';
import { configs } from '../matching/config.ts';
import { match } from '../matching/matcher.ts';
import type { MatchConfig } from '../matching/types.ts';
import { buildEntrants, type DropInput } from './entrants.ts';
import { planDrop, type Catalog, type DropPlan } from './plan.ts';
import { nextDropAt, podsCloseAt } from './schedule.ts';
import { endDuePods } from '../pods/end.ts';
import { podDroppedPush } from '../push/events.ts';
import { sendPushes, type Push, type SendPushes } from '../push/send.ts';
import { introDeadlineFor } from '../pods/rules.ts';

export const DROP_CONFIG: MatchConfig = configs.original;

/**
 * Transaction-scoped advisory lock key: only one drop runs at a time, so two overlapping job runs
 * working on different overdue drops can't place the same user in two pods.
 */
const DROP_JOB_LOCK = 4_242_001;

type Db = Pick<Database, 'select' | 'insert' | 'update' | 'selectDistinctOn'>;

/** The drop row that follows one scheduled at (or a moment of) `after`. */
export function nextDropRow(after: Date) {
  const scheduledAt = nextDropAt(after);
  return { scheduledAt, podsCloseAt: podsCloseAt(scheduledAt) };
}

/** Creates a drop row unless one is already scheduled at that time. */
export async function ensureDrop(
  db: Pick<Database, 'insert'>,
  row: { scheduledAt: Date; podsCloseAt: Date },
) {
  await db.insert(drops).values(row).onConflictDoNothing({ target: drops.scheduledAt });
}

export async function loadDropInput(db: Db): Promise<DropInput> {
  const [userRows, interestRows, traitRows, memberRows, lastEntries] = await Promise.all([
    db
      .select({
        id: users.id,
        birthdate: users.birthdate,
        gender: users.gender,
        openToGenders: users.openToGenders,
        energy: users.energy,
        neighborhood: users.neighborhood,
        profileCompletedAt: users.profileCompletedAt,
      })
      .from(users),
    db
      .select({
        userId: userInterests.userId,
        slug: interests.slug,
        category: interestCategories.slug,
      })
      .from(userInterests)
      .innerJoin(interests, eq(interests.id, userInterests.interestId))
      .innerJoin(interestCategories, eq(interestCategories.id, interests.categoryId)),
    db
      .select({ userId: userTraits.userId, slug: traits.slug })
      .from(userTraits)
      .innerJoin(traits, eq(traits.id, userTraits.traitId)),
    db
      .select({
        podId: podMembers.podId,
        userId: podMembers.userId,
        podStatus: pods.status,
        formedAt: pods.createdAt,
        introPostedAt: podMembers.introPostedAt,
        leftAt: podMembers.leftAt,
      })
      .from(podMembers)
      .innerJoin(pods, eq(pods.id, podMembers.podId)),
    db
      .selectDistinctOn([dropEntries.userId], {
        userId: dropEntries.userId,
        status: dropEntries.status,
      })
      .from(dropEntries)
      .innerJoin(drops, eq(drops.id, dropEntries.dropId))
      .orderBy(dropEntries.userId, desc(drops.scheduledAt)),
  ]);

  return {
    users: userRows,
    interests: interestRows,
    traits: traitRows,
    podMembers: memberRows.map((m) => ({
      podId: m.podId,
      userId: m.userId,
      podStatus: m.podStatus,
      formedAt: m.formedAt,
      introPosted: m.introPostedAt !== null,
      left: m.leftAt !== null,
    })),
    lastEntries,
  };
}

export async function loadCatalog(db: Db): Promise<Catalog> {
  const [interestRows, categoryRows, traitRows] = await Promise.all([
    db.select({ id: interests.id, slug: interests.slug, name: interests.name }).from(interests),
    db
      .select({ slug: interestCategories.slug, name: interestCategories.name })
      .from(interestCategories),
    db.select({ slug: traits.slug, name: traits.name }).from(traits),
  ]);
  return { interests: interestRows, categories: categoryRows, traits: traitRows };
}

/** Loads ready users, runs the matcher and plans the writes, without writing anything. */
export async function planDropAt(db: Db, dropAt: Date): Promise<DropPlan> {
  const [input, catalog] = await Promise.all([loadDropInput(db), loadCatalog(db)]);
  const entrants = buildEntrants(input, dropAt);
  return planDrop(match(entrants, DROP_CONFIG), DROP_CONFIG, catalog);
}

export async function saveDrop(
  tx: Db,
  drop: { id: string; podsCloseAt: Date },
  plan: DropPlan,
  completedAt: Date,
) {
  if (plan.entries.length > 0) {
    await tx.insert(dropEntries).values(plan.entries.map((e) => ({ ...e, dropId: drop.id })));
  }
  if (plan.pods.length > 0) {
    await tx
      .insert(conversations)
      .values(plan.pods.map((p) => ({ id: p.conversationId, kind: 'pod' as const })));
    await tx.insert(pods).values(
      plan.pods.map((p) => ({
        id: p.id,
        dropId: drop.id,
        conversationId: p.conversationId,
        city: p.city,
        pass: p.pass,
        headline: p.headline,
        introPrompt: p.introPrompt,
        introDeadline: introDeadlineFor(completedAt, drop.podsCloseAt),
        closesAt: drop.podsCloseAt,
      })),
    );
    await tx
      .insert(podMembers)
      .values(plan.pods.flatMap((p) => p.memberIds.map((userId) => ({ podId: p.id, userId }))));
    await tx
      .insert(conversationMembers)
      .values(
        plan.pods.flatMap((p) =>
          p.memberIds.map((userId) => ({ conversationId: p.conversationId, userId })),
        ),
      );
    const interestRows = plan.pods.flatMap((p) =>
      p.interestIds.map((interestId) => ({ podId: p.id, interestId })),
    );
    if (interestRows.length > 0) await tx.insert(podInterests).values(interestRows);
  }
  await tx.update(drops).set({ completedAt, stats: plan.stats }).where(eq(drops.id, drop.id));
}

export type DropOutcome =
  | { dropId: string; scheduledAt: Date; status: 'completed'; stats: DropPlan['stats'] }
  | { dropId: string; status: 'skipped' };

export interface DropOptions {
  /** Sends each drop's pushes once its transaction commits. */
  send?: SendPushes;
}

/**
 * Runs one drop in its own transaction, then sends its pushes (new pods, and pods it ended). The
 * advisory lock means only one drop runs at a time; the row lock and the completed_at check mean
 * a finished drop never reruns.
 */
export async function runDrop(
  db: Pick<Database, 'transaction'>,
  dropId: string,
  now: Date,
  { send = sendPushes }: DropOptions = {},
) {
  const pushes: Push[] = [];
  const outcome = await db.transaction(async (tx: Transaction): Promise<DropOutcome> => {
    const [lock] = (await tx.execute(
      sql`select pg_try_advisory_xact_lock(${DROP_JOB_LOCK}) as locked`,
    )) as unknown as { locked: boolean }[];
    if (!lock?.locked) return { dropId, status: 'skipped' };

    const [drop] = await tx
      .select({ id: drops.id, scheduledAt: drops.scheduledAt, podsCloseAt: drops.podsCloseAt })
      .from(drops)
      .where(and(eq(drops.id, dropId), isNull(drops.completedAt)))
      .for('update', { skipLocked: true });
    if (!drop) return { dropId, status: 'skipped' };

    // Pods close before the next drop; the lifecycle job usually got there first. Ending them here
    // (with their reveal) frees their members for this drop either way.
    await endDuePods(tx, drop.scheduledAt, now, { pushes });

    const plan = await planDropAt(tx, drop.scheduledAt);
    // a drop run after its own close time would form pods that are already over
    const closesAt = drop.podsCloseAt > now ? drop.podsCloseAt : podsCloseAt(now);
    await saveDrop(tx, { id: drop.id, podsCloseAt: closesAt }, plan, now);
    await ensureDrop(tx, nextDropRow(drop.scheduledAt));
    pushes.push(
      ...plan.pods.map((p) =>
        podDroppedPush(
          { podId: p.id, conversationId: p.conversationId, headline: p.headline },
          p.memberIds,
        ),
      ),
    );
    return { dropId, scheduledAt: drop.scheduledAt, status: 'completed', stats: plan.stats };
  });
  // after the commit: a rolled-back drop pushes nothing
  if (pushes.length > 0) await send(pushes);
  return outcome;
}

export interface RunSummary {
  drops: DropOutcome[];
  /** The earliest drop still to run, after this run. */
  nextDropAt: Date | null;
}

/** Job entry: runs every due drop, then makes sure an upcoming drop exists. */
export async function runDueDrops(
  now: Date,
  db: Pick<Database, 'select' | 'insert' | 'transaction'> = admin,
  options: DropOptions = {},
): Promise<RunSummary> {
  const due = await db
    .select({ id: drops.id })
    .from(drops)
    .where(and(lte(drops.scheduledAt, now), isNull(drops.completedAt)))
    .orderBy(asc(drops.scheduledAt));

  const outcomes: DropOutcome[] = [];
  for (const { id } of due) outcomes.push(await runDrop(db, id, now, options));

  const pendingDrop = () =>
    db
      .select({ scheduledAt: drops.scheduledAt })
      .from(drops)
      .where(isNull(drops.completedAt))
      .orderBy(asc(drops.scheduledAt))
      .limit(1);

  let [pending] = await pendingDrop();
  if (!pending) {
    await ensureDrop(db, nextDropRow(now));
    [pending] = await pendingDrop();
  }
  return { drops: outcomes, nextDropAt: pending?.scheduledAt ?? null };
}

/** For testing: schedules a drop at `now` (if none is) and runs it. */
export async function runDropNow(
  now: Date,
  db: Database = admin,
  options: DropOptions = {},
): Promise<RunSummary> {
  await ensureDrop(db, { scheduledAt: now, podsCloseAt: podsCloseAt(now) });
  return runDueDrops(now, db, options);
}
