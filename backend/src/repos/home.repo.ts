import { and, asc, desc, eq, gt, gte, inArray, isNull } from 'drizzle-orm';
import type { EndedPod, HomeResponse, Pod } from '@amity/validation';
import { dbAs, type Transaction } from '../db/index.ts';
import {
  connectionPicks,
  dropEntries,
  drops,
  interests,
  linkupCheckins,
  podInterests,
  podMembers,
  pods,
} from '../db/schema.ts';
import { nextDropAt } from '../drops/schedule.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { podmates } from './podmates.ts';

type ActivePod = {
  id: string;
  conversationId: string;
  headline: string;
  closesAt: Date;
  introPrompt: string;
  introDeadline: Date;
  introPostedAt: Date | null;
  members: { userId: string; introPostedAt: Date | null }[];
  commonInterests: string[];
  picks: string[];
};

/** How long after a pod ends it stays on home as the reveal and check-in. */
const ENDED_POD_DAYS = 7;

/** The caller's current pod, the next drop, and whether the last drop left the caller out. */
export async function getHome(auth: AuthLocals): Promise<HomeResponse> {
  const now = new Date();

  // everything here is read as the caller, so row-level security is what proves they're in the pod
  const { activePod, nextDrop, lastEntryStatus, lastPod } = await dbAs(auth).rls(async (tx) => {
    const [membership] = await tx
      .select({
        id: pods.id,
        conversationId: pods.conversationId,
        headline: pods.headline,
        closesAt: pods.closesAt,
        introPrompt: pods.introPrompt,
        introDeadline: pods.introDeadline,
        introPostedAt: podMembers.introPostedAt,
      })
      .from(podMembers)
      .innerJoin(pods, eq(pods.id, podMembers.podId))
      // a pod past its close time is over for the caller, even before the next drop marks it closed
      .where(
        and(
          eq(podMembers.userId, auth.user.id),
          isNull(podMembers.leftAt),
          eq(pods.status, 'active'),
          gt(pods.closesAt, now),
        ),
      )
      .orderBy(desc(pods.createdAt))
      .limit(1);

    const [upcoming] = await tx
      .select({ scheduledAt: drops.scheduledAt })
      .from(drops)
      .where(and(isNull(drops.completedAt), gt(drops.scheduledAt, now)))
      .orderBy(asc(drops.scheduledAt))
      .limit(1);

    if (!membership) {
      const [lastEntry] = await tx
        .select({ status: dropEntries.status })
        .from(dropEntries)
        .innerJoin(drops, eq(drops.id, dropEntries.dropId))
        .where(eq(dropEntries.userId, auth.user.id))
        .orderBy(desc(drops.scheduledAt))
        .limit(1);

      return {
        activePod: null,
        nextDrop: upcoming?.scheduledAt,
        lastEntryStatus: lastEntry?.status,
        lastPod: await findLastPod(tx, auth, now),
      };
    }

    const members = await tx
      .select({ userId: podMembers.userId, introPostedAt: podMembers.introPostedAt })
      .from(podMembers)
      .where(and(eq(podMembers.podId, membership.id), isNull(podMembers.leftAt)))
      .orderBy(asc(podMembers.joinedAt), asc(podMembers.userId));
    const common = await tx
      .select({ slug: interests.slug })
      .from(podInterests)
      .innerJoin(interests, eq(interests.id, podInterests.interestId))
      .where(eq(podInterests.podId, membership.id))
      .orderBy(asc(interests.slug));

    const picks = await tx
      .select({ pickedId: connectionPicks.pickedId })
      .from(connectionPicks)
      .where(
        and(eq(connectionPicks.podId, membership.id), eq(connectionPicks.pickerId, auth.user.id)),
      )
      .orderBy(asc(connectionPicks.createdAt), asc(connectionPicks.pickedId));

    const activePod: ActivePod = {
      ...membership,
      members,
      commonInterests: common.map((interest) => interest.slug),
      picks: picks.map((pick) => pick.pickedId),
    };
    return {
      activePod,
      nextDrop: upcoming?.scheduledAt,
      lastEntryStatus: undefined,
      lastPod: null,
    };
  });

  return {
    pod: activePod && (await toPod(auth, activePod, now)),
    nextDropAt: (nextDrop ?? nextDropAt(now)).toISOString(),
    unmatchedLastDrop: activePod === null && lastEntryStatus === 'unmatched',
    lastPod,
  };
}

/**
 * The caller's latest pod that dissolved or closed in the past week and that they didn't leave:
 * what home shows between pods, as the reveal and check-in.
 */
async function findLastPod(tx: Transaction, auth: AuthLocals, now: Date): Promise<EndedPod | null> {
  const since = new Date(now.getTime() - ENDED_POD_DAYS * 24 * 60 * 60 * 1000);
  const [ended] = await tx
    .select({
      id: pods.id,
      status: pods.status,
      dissolveReason: pods.dissolveReason,
      endedAt: pods.endedAt,
      revealedAt: pods.revealedAt,
      introPostedAt: podMembers.introPostedAt,
    })
    .from(podMembers)
    .innerJoin(pods, eq(pods.id, podMembers.podId))
    .where(
      and(
        eq(podMembers.userId, auth.user.id),
        isNull(podMembers.leftAt),
        inArray(pods.status, ['dissolved', 'closed']),
        gte(pods.endedAt, since),
      ),
    )
    .orderBy(desc(pods.endedAt))
    .limit(1);
  // the status filter above leaves only ended pods; endedAt is set whenever one ends
  if (!ended?.endedAt || ended.status === 'active') return null;

  const [checkin] = await tx
    .select({ answer: linkupCheckins.answer })
    .from(linkupCheckins)
    .where(and(eq(linkupCheckins.podId, ended.id), eq(linkupCheckins.userId, auth.user.id)));

  return {
    id: ended.id,
    status: ended.status,
    dissolveReason: ended.dissolveReason,
    endedAt: ended.endedAt.toISOString(),
    revealed: ended.revealedAt !== null,
    canCheckIn: ended.status === 'closed' && ended.introPostedAt !== null,
    checkinAnswer: checkin?.answer ?? null,
  };
}

async function toPod(auth: AuthLocals, pod: ActivePod, now: Date): Promise<Pod> {
  return {
    id: pod.id,
    conversationId: pod.conversationId,
    headline: pod.headline,
    commonInterests: pod.commonInterests,
    closesAt: pod.closesAt.toISOString(),
    introPrompt: pod.introPrompt,
    introDeadline: pod.introDeadline.toISOString(),
    introPosted: pod.introPostedAt !== null,
    picks: pod.picks,
    members: (
      await podmates(
        auth,
        pod.members.map((member) => member.userId),
        now,
      )
    ).map((podmate) => ({
      ...podmate,
      introPosted: pod.members.some((m) => m.userId === podmate.id && m.introPostedAt !== null),
    })),
  };
}
