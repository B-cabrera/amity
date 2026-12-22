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

/** Everything the drop job reads before matching. */
export interface DropInput {
  users: UserRow[];
  /** Picked interests with their category slugs. */
  interests: { userId: string; slug: string; category: string }[];
  traits: { userId: string; slug: string }[];
  /** Every pod membership, past and present. */
  podMembers: { podId: string; userId: string; active: boolean }[];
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
 * Ready users as matcher entrants. Ready means onboarding is complete, the user has a covered
 * neighborhood (not the waitlist) and isn't in an active pod. Everyone they've ever shared a pod
 * with is excluded; a user left unmatched by their last drop gets priority.
 */
export function buildEntrants(input: DropInput, dropAt: Date): Entrant[] {
  const today = dropDate(dropAt);
  const empty = new Set<never>();

  const inActivePod = new Set(input.podMembers.filter((m) => m.active).map((m) => m.userId));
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
      priority: unmatchedLast.has(user.id) ? 1 : 0,
      excluded: podmates.get(user.id) ?? empty,
    });
  }
  return entrants;
}
