import type { EndedPod, HomeResponse, Pod, PodMember, ProfileResponse } from '@amity/validation';

/** The part of a query result the screen depends on. */
export type QuerySnapshot<T> = { data: T | undefined; isError: boolean };

export type HomeView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'waitlist'; city: string }
  | { kind: 'pod'; pod: Pod; nextDropAt: string }
  | { kind: 'ended'; lastPod: EndedPod; nextDropAt: string }
  | { kind: 'unmatched'; nextDropAt: string }
  | { kind: 'waiting'; nextDropAt: string };

/**
 * Which Home to show. Waitlist users never see drops, so they don't wait on (or fail with) the
 * home query. Data already on screen wins over a failed refetch.
 */
export function selectHomeView(
  profile: QuerySnapshot<ProfileResponse>,
  home: QuerySnapshot<HomeResponse>,
): HomeView {
  if (profile.data?.location?.kind === 'waitlist') {
    return { kind: 'waitlist', city: profile.data.location.city };
  }

  if (home.data && profile.data) {
    const { pod, nextDropAt, unmatchedLastDrop, lastPod } = home.data;
    if (pod) return { kind: 'pod', pod, nextDropAt };
    // a pod that just ended says more than a missed drop does
    if (lastPod) return { kind: 'ended', lastPod, nextDropAt };
    return { kind: unmatchedLastDrop ? 'unmatched' : 'waiting', nextDropAt };
  }

  return profile.isError || home.isError ? { kind: 'error' } : { kind: 'loading' };
}

export type PodFace = { member: PodMember; label: string; isYou: boolean };

/** Podmates for the faces row: everyone else first, the caller last and called "You". */
export function podFaces(members: PodMember[], selfId: string): PodFace[] {
  const faces = members.map((member) => ({
    member,
    label: member.id === selfId ? 'You' : member.firstName,
    isYou: member.id === selfId,
  }));
  return [...faces.filter((face) => !face.isYou), ...faces.filter((face) => face.isYou)];
}

export const initial = (firstName: string) => firstName.trim().charAt(0).toUpperCase();

/** "hiking-trails" → "Hiking trails", for a slug the catalog doesn't know (yet). */
const humanize = (slug: string) => {
  const words = slug.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Interest names for slugs, using the catalog when it has loaded. */
export function interestNames(
  slugs: string[],
  catalog: { categories: { interests: { slug: string; name: string }[] }[] } | undefined,
) {
  const names = new Map<string, string>();
  for (const category of catalog?.categories ?? []) {
    for (const interest of category.interests) names.set(interest.slug, interest.name);
  }
  return slugs.map((slug) => names.get(slug) ?? humanize(slug));
}

export type EndedPodCopy = { title: string; body: string };

/** What an ended pod says about itself, by how it ended. */
export function endedPodCopy(lastPod: EndedPod): EndedPodCopy {
  if (lastPod.status === 'dissolved') {
    return lastPod.dissolveReason === 'too_few_members'
      ? {
          title: 'Your pod emptied out',
          body: "That's on them, not you. Your next pod is on its way.",
        }
      : {
          title: "Your pod didn't get going",
          body: "Not enough people said hello this time, and that's okay. A fresh pod is on its way.",
        };
  }
  return { title: 'Your pod has closed.', body: 'Thanks for being part of it.' };
}

/** How the app found out whether a reveal exists for the ended pod. */
export type RevealLookup = 'pending' | 'found' | 'missing' | 'failed';

/** Only pods the caller can't already tell qualify for a reveal need a look at the reveal itself. */
export const needsRevealLookup = (lastPod: EndedPod) => lastPod.revealed && !lastPod.canCheckIn;

export type RevealAction = 'see-reveal' | 'revealing-soon' | 'checking' | 'none';

/**
 * What the ended-pod card offers. Members who never posted an intro get an ended pod but no
 * reveal, which only the reveal request itself can tell (`lookup`, needed when
 * `needsRevealLookup`). A failed lookup still offers the reveal, whose screen can retry.
 */
export function revealAction(lastPod: EndedPod, lookup?: RevealLookup): RevealAction {
  if (!lastPod.revealed) return 'revealing-soon';
  if (!needsRevealLookup(lastPod)) return 'see-reveal';
  if (lookup === 'missing') return 'none';
  if (lookup === 'found' || lookup === 'failed') return 'see-reveal';
  return 'checking';
}
