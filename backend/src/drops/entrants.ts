import { ageOn, findNeighborhood, type EnergyLevel, type Gender } from '@amity/validation';
import type { Entrant } from '../matching/types.ts';
import { DROP_SCHEDULE } from './schedule.ts';

/** A user row as the drop job loads it. */
export interface UserRow {
  id: string;
  birthdate: string | null;
  gender: Gender | null;
  openToGenders: Gender[];
  energy: EnergyLevel | null;
  neighborhood: string | null;
  profileCompletedAt: Date | null;
}

/** One pod membership as the drop job loads it. */
export interface PodMemberRow {
  podId: string;
  userId: string;
  podStatus: 'active' | 'dissolved' | 'closed';
  /** When the pod formed. */
  formedAt: Date;
  introPosted: boolean;
  left: boolean;
}

/** Everything the drop job reads before matching. */
export interface DropInput {
  users: UserRow[];
  /** Picked interests with their category slugs. */
  interests: { userId: string; slug: string; category: string }[];
  traits: { userId: string; slug: string }[];
  /** Every pod membership, past and present. */
  podMembers: PodMemberRow[];
  /** Each user's most recent drop entry. */
  lastEntries: { userId: string; status: 'matched' | 'unmatched' }[];
}

/**
 * The calendar date of `instant` in the drop's time zone, as a Date whose local fields read that
 * date (what ageOn expects), so ages don't depend on the server's time zone.
 */
export function dropDate(instant: Date, timeZone: string = DROP_SCHEDULE.timeZone): Date {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone })
    .format(instant)
    .split('-')
    .map(Number);
  return new Date(year, month - 1, day);
}

const group = <T, V>(rows: T[], key: (row: T) => string, value: (row: T) => V) => {
  const map = new Map<string, Set<V>>();
  for (const row of rows) {
    const k = key(row);
    if (!map.has(k)) map.set(k, new Set());
    map.get(k)!.add(value(row));
  }
  return map;
};

/**
 * Users whose most recent pod dissolved after they posted their intro (and stayed): the pod fell
 * through for reasons other than them, so they go first next time.
 */
export function droppedByDissolvedPod(podMembers: readonly PodMemberRow[]): Set<string> {
  const latest = new Map<string, PodMemberRow>();
  for (const m of podMembers) {
    const current = latest.get(m.userId);
    if (!current || m.formedAt > current.formedAt) latest.set(m.userId, m);
  }
  return new Set(
    [...latest.values()]
      .filter((m) => m.podStatus === 'dissolved' && m.introPosted && !m.left)
      .map((m) => m.userId),
  );
}

/**
 * Ready users as matcher entrants. Ready means onboarding is complete, the user has a covered
 * neighborhood (not the waitlist) and isn't still in an active pod (leaving one frees them).
 * Everyone they've ever shared a pod with is excluded, including members who left. A user left
 * unmatched by their last drop, or whose last pod dissolved after they posted an intro, gets
 * priority.
 */
export function buildEntrants(input: DropInput, dropAt: Date): Entrant[] {
  const today = dropDate(dropAt);
  const empty = new Set<never>();

  const inActivePod = new Set(
    input.podMembers.filter((m) => m.podStatus === 'active' && !m.left).map((m) => m.userId),
  );
  const membersByPod = group(
    input.podMembers,
    (m) => m.podId,
    (m) => m.userId,
  );
  const podmates = new Map<string, Set<string>>();
  for (const members of membersByPod.values()) {
    for (const userId of members) {
      if (!podmates.has(userId)) podmates.set(userId, new Set());
      for (const other of members) if (other !== userId) podmates.get(userId)!.add(other);
    }
  }

  const interests = group(
    input.interests,
    (r) => r.userId,
    (r) => r.slug,
  );
  const categories = group(
    input.interests,
    (r) => r.userId,
    (r) => r.category,
  );
  const traits = group(
    input.traits,
    (r) => r.userId,
    (r) => r.slug,
  );
  const unmatchedLast = new Set(
    input.lastEntries.filter((e) => e.status === 'unmatched').map((e) => e.userId),
  );
  const dissolvedLast = droppedByDissolvedPod(input.podMembers);

  const entrants: Entrant[] = [];
  for (const user of input.users) {
    if (!user.profileCompletedAt || inActivePod.has(user.id)) continue;
    const { birthdate, gender, energy } = user;
    if (!birthdate || !gender || !energy) continue;
    const home = user.neighborhood ? findNeighborhood(user.neighborhood) : undefined;
    if (!home) continue;

    entrants.push({
      id: user.id,
      age: ageOn(birthdate, today),
      gender,
      openTo: new Set([gender, ...user.openToGenders]),
      interests: interests.get(user.id) ?? empty,
      categories: categories.get(user.id) ?? empty,
      energy,
      traits: traits.get(user.id) ?? empty,
      city: home.city,
      lat: home.lat,
      lng: home.lng,
      priority: unmatchedLast.has(user.id) || dissolvedLast.has(user.id) ? 1 : 0,
      excluded: podmates.get(user.id) ?? empty,
    });
  }
  return entrants;
}
