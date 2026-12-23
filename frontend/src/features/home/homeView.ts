import type { HomeResponse, Pod, Podmate, ProfileResponse } from '@amity/validation';

/** The part of a query result the screen depends on. */
export type QuerySnapshot<T> = { data: T | undefined; isError: boolean };

export type HomeView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'waitlist'; city: string }
  | { kind: 'pod'; pod: Pod; nextDropAt: string }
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
    const { pod, nextDropAt, unmatchedLastDrop } = home.data;
    if (pod) return { kind: 'pod', pod, nextDropAt };
    return { kind: unmatchedLastDrop ? 'unmatched' : 'waiting', nextDropAt };
  }

  return profile.isError || home.isError ? { kind: 'error' } : { kind: 'loading' };
}

export type PodFace = { member: Podmate; label: string; isYou: boolean };

/** Podmates for the faces row: everyone else first, the caller last and called "You". */
export function podFaces(members: Podmate[], selfId: string): PodFace[] {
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
