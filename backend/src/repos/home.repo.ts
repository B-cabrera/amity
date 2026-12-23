import { and, asc, desc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { ageOn, type HomeResponse, type Pod, type Podmate } from '@amity/validation';
import { admin, dbAs } from '../db/index.ts';
import {
  dropEntries,
  drops,
  interests,
  podInterests,
  podMembers,
  pods,
  traits,
  userInterests,
  users,
  userTraits,
} from '../db/schema.ts';
import { nextDropAt } from '../drops/schedule.ts';
import { getLogger } from '../logger.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { signAvatar } from '../util/avatar.ts';

const LOGGER = getLogger('home.repo.ts');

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
};

/** The caller's current pod, the next drop, and whether the last drop left the caller out. */
export async function getHome(auth: AuthLocals): Promise<HomeResponse> {
  const now = new Date();

  // everything here is read as the caller, so row-level security is what proves they're in the pod
  const { activePod, nextDrop, lastEntryStatus } = await dbAs(auth).rls(async (tx) => {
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

    const activePod: ActivePod = {
      ...membership,
      members,
      commonInterests: common.map((interest) => interest.slug),
    };
    return { activePod, nextDrop: upcoming?.scheduledAt, lastEntryStatus: undefined };
  });

  return {
    pod: activePod && (await toPod(auth, activePod, now)),
    nextDropAt: (nextDrop ?? nextDropAt(now)).toISOString(),
    unmatchedLastDrop: activePod === null && lastEntryStatus === 'unmatched',
    lastPod: null,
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
    picks: [],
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

/**
 * Members' public profiles. Users can only read their own row, so these go through `admin`, which
 * is why the ids must come from a membership the caller already proved and only the fields podmates
 * may see are selected: never gender, energy, neighborhood, phone or birthdate itself.
 */
async function podmates(auth: AuthLocals, memberIds: string[], now: Date): Promise<Podmate[]> {
  const profiles = await admin
    .select({
      id: users.id,
      firstName: users.firstName,
      bio: users.bio,
      avatarPath: users.avatarPath,
      birthdate: users.birthdate,
    })
    .from(users)
    .where(inArray(users.id, memberIds));
  const interestRows = await admin
    .select({ userId: userInterests.userId, slug: interests.slug })
    .from(userInterests)
    .innerJoin(interests, eq(interests.id, userInterests.interestId))
    .where(inArray(userInterests.userId, memberIds))
    .orderBy(asc(interests.slug));
  const traitRows = await admin
    .select({ userId: userTraits.userId, slug: traits.slug })
    .from(userTraits)
    .innerJoin(traits, eq(traits.id, userTraits.traitId))
    .where(inArray(userTraits.userId, memberIds))
    .orderBy(asc(traits.slug));

  const slugsByUser = (rows: { userId: string; slug: string }[]) => {
    const byUser = new Map<string, string[]>();
    for (const { userId, slug } of rows) byUser.set(userId, [...(byUser.get(userId) ?? []), slug]);
    return byUser;
  };
  const interestsByUser = slugsByUser(interestRows);
  const traitsByUser = slugsByUser(traitRows);
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));

  const result: Podmate[] = [];
  for (const id of memberIds) {
    const profile = profileById.get(id);
    if (!profile?.firstName || !profile.birthdate) {
      // pods are only formed from finished profiles, so this shouldn't happen
      LOGGER.warn(`Pod member ${id} has no name or birthdate, so they are left out`);
      continue;
    }

    result.push({
      id,
      firstName: profile.firstName,
      avatar: await avatarOf(auth, profile.avatarPath),
      age: ageOn(profile.birthdate, now),
      bio: profile.bio,
      interests: interestsByUser.get(id) ?? [],
      traits: traitsByUser.get(id) ?? [],
    });
  }
  return result;
}

/** A photo that can't be signed shouldn't take the whole home screen down with it. */
async function avatarOf(auth: AuthLocals, path: string | null) {
  if (!path) return null;

  try {
    return await signAvatar(auth, path);
  } catch (error) {
    LOGGER.warn(`${error instanceof Error ? error.message : error} (${path})`);
    return null;
  }
}
