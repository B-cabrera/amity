import { and, asc, eq, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { StatusCodes } from 'http-status-codes';
import {
  ErrorCode,
  type CheckinResponse,
  type ConnectionGroup,
  type Message,
  type PicksResponse,
  type PostIntroRequest,
  type Reveal,
  type SaveCheckinRequest,
  type SavePicksRequest,
} from '@amity/validation';
import { admin, dbAs, type Transaction } from '../db/index.ts';
import {
  connectionGroupMembers,
  connectionGroups,
  connectionPicks,
  connections,
  linkupCheckins,
  messages,
  podMembers,
  pods,
} from '../db/schema.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { startChatPush } from '../push/chat.ts';
import { AmityError } from '../util/AmityError.ts';
import { messageColumns, toMessage } from './messages.repo.ts';
import { podmates } from './podmates.ts';

/** Same answer for a pod that doesn't exist and one the caller isn't (or is no longer) in. */
const NO_POD = () => new AmityError(StatusCodes.NOT_FOUND, 'Pod not found.');
const POD_ENDED = () => new AmityError(StatusCodes.CONFLICT, 'This pod has ended.');
const INTRO_REQUIRED = () =>
  new AmityError(StatusCodes.FORBIDDEN, 'Post your intro first.', ErrorCode.IntroRequired);

/** The caller's own row of a pod, with the pod's state. Read as the caller, so only their pods show. */
async function findMembership(tx: Transaction, auth: AuthLocals, podId: string) {
  const [membership] = await tx
    .select({
      conversationId: pods.conversationId,
      status: pods.status,
      dissolveReason: pods.dissolveReason,
      closesAt: pods.closesAt,
      revealedAt: pods.revealedAt,
      introPostedAt: podMembers.introPostedAt,
      leftAt: podMembers.leftAt,
    })
    .from(podMembers)
    .innerJoin(pods, eq(pods.id, podMembers.podId))
    .where(and(eq(podMembers.podId, podId), eq(podMembers.userId, auth.user.id)));
  return membership;
}

type Membership = NonNullable<Awaited<ReturnType<typeof findMembership>>>;

/**
 * Holds a share lock on the pod row while it's still active and open, for the writes below. The job
 * that ends a pod takes this row `for update` before it reads intros and picks for the reveal, so a
 * write either lands before the reveal reads it or waits and then finds the pod ended. The
 * comparisons go through drizzle operators so `now` is encoded by the column; a bare Date in a
 * `sql` template is sent as `Date.toString()`, which Postgres rejects.
 */
const podStillOpen = (podId: string, now: Date) =>
  sql`exists (select 1 from ${pods} where ${and(eq(pods.id, podId), eq(pods.status, 'active'), gt(pods.closesAt, now))} for share)`;

/** A pod past its close time is over even before the next drop marks it closed. */
const isOver = (pod: Pick<Membership, 'status' | 'closesAt'>, now: Date) =>
  pod.status !== 'active' || pod.closesAt <= now;

/**
 * Posts the caller's intro to the pod chat, which unlocks the chat for them. Retrying with the
 * same clientId returns the intro already saved (`created: false`).
 */
export async function postIntro(
  auth: AuthLocals,
  podId: string,
  { body, clientId }: PostIntroRequest,
): Promise<{ message: Message; created: boolean }> {
  const membership = await dbAs(auth).rls((tx) => findMembership(tx, auth, podId));
  if (!membership || membership.leftAt) throw NO_POD();
  const now = new Date();
  if (isOver(membership, now)) throw POD_ENDED();

  const result = await admin.transaction(async (tx) => {
    // claiming the slot first makes concurrent intros race-safe: only one can win it
    const claimed = await tx
      .update(podMembers)
      .set({ introPostedAt: now })
      .where(
        and(
          eq(podMembers.podId, podId),
          eq(podMembers.userId, auth.user.id),
          isNull(podMembers.introPostedAt),
          isNull(podMembers.leftAt),
          podStillOpen(podId, now),
        ),
      )
      .returning({ userId: podMembers.userId });

    if (claimed.length > 0) {
      const [inserted] = await tx
        .insert(messages)
        .values({
          conversationId: membership.conversationId,
          userId: auth.user.id,
          kind: 'intro',
          body,
          clientId,
        })
        .onConflictDoNothing({ target: [messages.userId, messages.clientId] })
        .returning(messageColumns);
      // the clientId belongs to another message; throwing undoes the claim above
      if (!inserted) {
        throw new AmityError(StatusCodes.CONFLICT, 'That message was already sent somewhere else.');
      }
      return { message: toMessage(inserted), created: true };
    }

    // the intro was posted already: only a retry of that same send is fine
    const [existing] = await tx
      .select(messageColumns)
      .from(messages)
      .where(and(eq(messages.userId, auth.user.id), eq(messages.clientId, clientId)));
    if (
      !existing ||
      existing.kind !== 'intro' ||
      existing.conversationId !== membership.conversationId
    ) {
      throw new AmityError(StatusCodes.CONFLICT, 'You already posted your intro.');
    }
    return { message: toMessage(existing), created: false };
  });
  // after the commit, so a rolled-back intro never pushes
  if (result.created) {
    startChatPush({ conversationId: membership.conversationId, senderId: auth.user.id, body });
  }
  return result;
}

/**
 * Leaves an active pod quietly (no message in the chat). The caller's picks, and the picks of
 * them, are dropped. Leaving again is fine. A pod that is down to too few members is dissolved by
 * the lifecycle job, not here.
 */
export async function leavePod(auth: AuthLocals, podId: string): Promise<void> {
  const membership = await dbAs(auth).rls((tx) => findMembership(tx, auth, podId));
  if (!membership) throw NO_POD();
  if (membership.leftAt) return;
  const now = new Date();
  if (isOver(membership, now)) throw POD_ENDED();

  await admin.transaction(async (tx) => {
    const left = await tx
      .update(podMembers)
      .set({ leftAt: now })
      .where(
        and(
          eq(podMembers.podId, podId),
          eq(podMembers.userId, auth.user.id),
          isNull(podMembers.leftAt),
          podStillOpen(podId, now),
        ),
      )
      .returning({ userId: podMembers.userId });
    // ended (or left) since the check above; nothing to drop
    if (left.length === 0) return;
    await tx
      .delete(connectionPicks)
      .where(
        and(
          eq(connectionPicks.podId, podId),
          or(
            eq(connectionPicks.pickerId, auth.user.id),
            eq(connectionPicks.pickedId, auth.user.id),
          ),
        ),
      );
  });
}

/** Replaces the caller's private picks in a pod. */
export async function savePicks(
  auth: AuthLocals,
  podId: string,
  { userIds }: SavePicksRequest,
): Promise<PicksResponse> {
  const membership = await dbAs(auth).rls((tx) => findMembership(tx, auth, podId));
  if (!membership || membership.leftAt) throw NO_POD();
  if (!membership.introPostedAt) throw INTRO_REQUIRED();
  const now = new Date();
  if (isOver(membership, now)) throw POD_ENDED();

  await admin.transaction(async (tx) => {
    if (userIds.length > 0) {
      // Locked until the end of the transaction, so nobody can leave between this check and the save.
      const pickable = await tx
        .select({ userId: podMembers.userId })
        .from(podMembers)
        .where(
          and(
            eq(podMembers.podId, podId),
            inArray(podMembers.userId, userIds),
            isNull(podMembers.leftAt),
            isNotNull(podMembers.introPostedAt),
            podStillOpen(podId, now),
          ),
        )
        .for('share');
      const pickableIds = new Set(pickable.map((member) => member.userId));
      if (userIds.includes(auth.user.id) || userIds.some((id) => !pickableIds.has(id))) {
        throw new AmityError(
          StatusCodes.BAD_REQUEST,
          'You can only pick other people in your pod who posted an intro.',
        );
      }
    }

    await tx
      .delete(connectionPicks)
      .where(and(eq(connectionPicks.podId, podId), eq(connectionPicks.pickerId, auth.user.id)));
    if (userIds.length > 0) {
      await tx
        .insert(connectionPicks)
        .values(userIds.map((pickedId) => ({ podId, pickerId: auth.user.id, pickedId })));
    }
  });

  return { userIds };
}

/**
 * The caller's reveal of an ended pod. Only members who posted an intro and stayed get one, and
 * only once the lifecycle job has worked it out; anyone else gets 404.
 */
export async function getReveal(auth: AuthLocals, podId: string): Promise<Reveal> {
  const now = new Date();

  // everything here is read as the caller: row-level security shows them only their own
  // connections, groups and check-in
  const { membership, connectionRows, groupRows, checkin } = await dbAs(auth).rls(async (tx) => {
    const membership = await findMembership(tx, auth, podId);
    if (
      !membership ||
      membership.leftAt ||
      !membership.introPostedAt ||
      !membership.revealedAt ||
      membership.status === 'active'
    ) {
      throw NO_POD();
    }

    const connectionRows = await tx
      .select({
        userAId: connections.userAId,
        userBId: connections.userBId,
        conversationId: connections.conversationId,
      })
      .from(connections)
      .where(
        and(
          eq(connections.podId, podId),
          isNull(connections.disconnectedAt),
          or(eq(connections.userAId, auth.user.id), eq(connections.userBId, auth.user.id)),
        ),
      )
      .orderBy(asc(connections.createdAt), asc(connections.id));
    const groupRows = await tx
      .select({
        groupId: connectionGroupMembers.groupId,
        conversationId: connectionGroups.conversationId,
        userId: connectionGroupMembers.userId,
      })
      .from(connectionGroupMembers)
      .innerJoin(connectionGroups, eq(connectionGroups.id, connectionGroupMembers.groupId))
      .where(eq(connectionGroups.podId, podId))
      .orderBy(
        asc(connectionGroups.createdAt),
        asc(connectionGroups.id),
        asc(connectionGroupMembers.userId),
      );
    const [checkin] = await tx
      .select({ answer: linkupCheckins.answer })
      .from(linkupCheckins)
      .where(and(eq(linkupCheckins.podId, podId), eq(linkupCheckins.userId, auth.user.id)));

    return { membership, connectionRows, groupRows, checkin };
  });

  const connected = connectionRows.map(({ userAId, userBId, conversationId }) => ({
    userId: userAId === auth.user.id ? userBId : userAId,
    conversationId,
  }));
  // ids come from rows the caller can see (their connections and groups), so reading their
  // public profiles is allowed
  const profiles = new Map(
    (
      await podmates(auth, [...new Set([...connected, ...groupRows].map((row) => row.userId))], now)
    ).map((podmate) => [podmate.id, podmate]),
  );

  const groups: ConnectionGroup[] = [...Map.groupBy(groupRows, (row) => row.groupId)].map(
    ([id, rows]) => ({
      id,
      conversationId: rows[0]!.conversationId,
      members: rows.flatMap(({ userId }) => profiles.get(userId) ?? []),
    }),
  );

  return {
    podId,
    status: membership.status as 'dissolved' | 'closed',
    dissolveReason: membership.dissolveReason,
    connections: connected.flatMap(({ userId, conversationId }) => {
      const profile = profiles.get(userId);
      return profile ? [{ ...profile, conversationId }] : [];
    }),
    groups,
    canCheckIn: membership.status === 'closed',
    checkinAnswer: checkin?.answer ?? null,
  };
}

/** Saves (or changes) the caller's "did you link up?" answer for a pod that ran its full course. */
export async function saveCheckin(
  auth: AuthLocals,
  podId: string,
  { answer }: SaveCheckinRequest,
): Promise<CheckinResponse> {
  const membership = await dbAs(auth).rls((tx) => findMembership(tx, auth, podId));
  if (!membership || membership.leftAt || !membership.introPostedAt) throw NO_POD();
  if (membership.status === 'active') throw NO_POD();
  if (membership.status === 'dissolved') {
    throw new AmityError(
      StatusCodes.CONFLICT,
      'This pod ended early, so there is nothing to check in on.',
    );
  }

  await admin
    .insert(linkupCheckins)
    .values({ podId, userId: auth.user.id, answer })
    .onConflictDoUpdate({
      target: [linkupCheckins.podId, linkupCheckins.userId],
      set: { answer, updatedAt: new Date() },
    });

  return { answer };
}
