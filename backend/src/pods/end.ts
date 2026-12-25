/**
 * Ending pods: dissolve or close, then the reveal, in the caller's transaction. Both the drop job
 * and the lifecycle job use it; the row lock and the status check mean a pod ends (and reveals)
 * exactly once whichever gets there first.
 */
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { DissolveReason } from '@amity/validation';
import type { Database } from '../db/index.ts';
import {
  connectionGroupMembers,
  connectionGroups,
  connectionPicks,
  connections,
  conversationMembers,
  conversations,
  messages,
  podMembers,
  pods,
} from '../db/schema.ts';
import { podDissolvedPush, revealReadyPush } from '../push/events.ts';
import type { Push } from '../push/send.ts';
import { planReveal, type Reveal } from './reveal.ts';
import { podEnding, revealEligible, type PodEnding } from './rules.ts';

export type Db = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;

export interface EndedPod {
  podId: string;
  status: PodEnding['status'];
  reason: DissolveReason | null;
  /** Mutual picks revealed. */
  connections: number;
  /** Size of each connection group revealed. */
  groups: number[];
}

export interface EndOptions {
  /** Work out what would happen without locking or writing (for a read-only transaction). */
  dryRun?: boolean;
  newId?: () => string;
  /**
   * Collects the pushes for each pod that ends, for the caller to send once its transaction
   * commits (both jobs call this inside theirs).
   */
  pushes?: Push[];
}

/** Posted in the pod chat when it ends. */
export function endedMessage(ending: PodEnding): string {
  if (ending.status === 'closed') return 'This pod has closed. Check Home for your reveal.';
  if (ending.reason === 'few_intros') {
    return 'This pod has ended because not enough people posted an intro. Check Home for your reveal.';
  }
  return 'This pod has ended because too few members are left. Check Home for your reveal.';
}

/**
 * Active pods that end at `at`, by id so every job locks them in the same order. A cheap scan;
 * endPod checks again under the row lock.
 */
export async function findEndingPods(db: Db, at: Date): Promise<string[]> {
  const active = await db
    .select({ id: pods.id, introDeadline: pods.introDeadline, closesAt: pods.closesAt })
    .from(pods)
    .where(eq(pods.status, 'active'))
    .orderBy(asc(pods.id));
  if (active.length === 0) return [];

  const members = await db
    .select({
      podId: podMembers.podId,
      introPostedAt: podMembers.introPostedAt,
      leftAt: podMembers.leftAt,
    })
    .from(podMembers)
    .where(
      inArray(
        podMembers.podId,
        active.map((p) => p.id),
      ),
    );
  const byPod = Map.groupBy(members, (m) => m.podId);
  return active
    .filter((pod) => podEnding({ ...pod, members: byPod.get(pod.id) ?? [] }, at) !== null)
    .map((pod) => pod.id);
}

/**
 * Ends one pod if its rules say so at `at`: locks the row, sets the status and reveal time, saves
 * mutual picks as connections and each maximal all-mutual set of 3+ as a group, each with its own
 * chat, and posts a system message. null if the pod is gone, already ended or no longer due.
 */
export async function endPod(
  db: Db,
  podId: string,
  at: Date,
  endedAt: Date,
  { dryRun = false, newId = () => crypto.randomUUID(), pushes }: EndOptions = {},
): Promise<EndedPod | null> {
  const query = db
    .select({
      id: pods.id,
      status: pods.status,
      introDeadline: pods.introDeadline,
      closesAt: pods.closesAt,
      conversationId: pods.conversationId,
    })
    .from(pods)
    .where(eq(pods.id, podId));
  const [pod] = dryRun ? await query : await query.for('update');
  if (!pod || pod.status !== 'active') return null;

  const members = await db
    .select({
      userId: podMembers.userId,
      introPostedAt: podMembers.introPostedAt,
      leftAt: podMembers.leftAt,
    })
    .from(podMembers)
    .where(eq(podMembers.podId, podId));
  const ending = podEnding({ ...pod, members }, at);
  if (!ending) return null;

  const picks = await db
    .select({ pickerId: connectionPicks.pickerId, pickedId: connectionPicks.pickedId })
    .from(connectionPicks)
    .where(eq(connectionPicks.podId, podId));
  const reveal = planReveal(revealEligible(members), picks);
  const outcome: EndedPod = {
    podId,
    status: ending.status,
    reason: ending.status === 'dissolved' ? ending.reason : null,
    connections: reveal.connections.length,
    groups: reveal.groups.map((g) => g.length),
  };
  if (dryRun) return outcome;

  const [ended] = await db
    .update(pods)
    .set({ status: ending.status, dissolveReason: outcome.reason, endedAt, revealedAt: endedAt })
    .where(and(eq(pods.id, podId), eq(pods.status, 'active'), isNull(pods.revealedAt)))
    .returning({ id: pods.id });
  if (!ended) return null;

  await saveConnections(db, podId, reveal.connections, newId);
  await saveGroups(db, podId, reveal.groups, newId);
  await db.insert(messages).values({
    conversationId: pod.conversationId,
    kind: 'system',
    body: endedMessage(ending),
  });
  pushes?.push(
    ending.status === 'dissolved'
      ? podDissolvedPush(
          podId,
          ending.reason,
          members.filter((m) => m.leftAt === null).map((m) => m.userId),
        )
      : revealReadyPush(podId, revealEligible(members)),
  );
  return outcome;
}

/** Saves each mutual pick as a connection and opens its 1-on-1 chat. */
async function saveConnections(
  db: Db,
  podId: string,
  pairs: Reveal['connections'],
  newId: () => string,
): Promise<void> {
  if (pairs.length === 0) return;
  const chats = pairs.map((pair) => ({ ...pair, conversationId: newId() }));
  await db
    .insert(conversations)
    .values(chats.map((c) => ({ id: c.conversationId, kind: 'direct' as const })));
  const saved = await db
    .insert(connections)
    .values(chats.map((c) => ({ ...c, podId })))
    .onConflictDoNothing({ target: [connections.userAId, connections.userBId] })
    .returning({ conversationId: connections.conversationId });

  // a pair that was already connected keeps the chat it has
  const savedIds = new Set(saved.map((s) => s.conversationId));
  const unused = chats.filter((c) => !savedIds.has(c.conversationId));
  if (unused.length > 0) {
    await db.delete(conversations).where(
      inArray(
        conversations.id,
        unused.map((c) => c.conversationId),
      ),
    );
  }

  const members = chats
    .filter((c) => savedIds.has(c.conversationId))
    .flatMap(({ conversationId, userAId, userBId }) => [
      { conversationId, userId: userAId },
      { conversationId, userId: userBId },
    ]);
  if (members.length > 0) await db.insert(conversationMembers).values(members);
}

/** Saves each group and opens its group chat. */
async function saveGroups(
  db: Db,
  podId: string,
  memberLists: Reveal['groups'],
  newId: () => string,
): Promise<void> {
  if (memberLists.length === 0) return;
  const groups = memberLists.map((memberIds) => ({
    id: newId(),
    conversationId: newId(),
    memberIds,
  }));
  await db
    .insert(conversations)
    .values(groups.map((g) => ({ id: g.conversationId, kind: 'group' as const })));
  await db
    .insert(conversationMembers)
    .values(
      groups.flatMap(({ conversationId, memberIds }) =>
        memberIds.map((userId) => ({ conversationId, userId })),
      ),
    );
  await db
    .insert(connectionGroups)
    .values(groups.map(({ id, conversationId }) => ({ id, podId, conversationId })));
  await db
    .insert(connectionGroupMembers)
    .values(groups.flatMap((g) => g.memberIds.map((userId) => ({ groupId: g.id, userId }))));
}

/** Ends every active pod due at `at`, recording `endedAt` as when it ended. */
export async function endDuePods(
  db: Db,
  at: Date,
  endedAt: Date = at,
  options: EndOptions = {},
): Promise<EndedPod[]> {
  const ended: EndedPod[] = [];
  for (const podId of await findEndingPods(db, at)) {
    const outcome = await endPod(db, podId, at, endedAt, options);
    if (outcome) ended.push(outcome);
  }
  return ended;
}
