import { asc, eq, inArray } from 'drizzle-orm';
import { ageOn, type Podmate } from '@amity/validation';
import { admin } from '../db/index.ts';
import { interests, traits, userInterests, users, userTraits } from '../db/schema.ts';
import { getLogger } from '../logger.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { signAvatar } from '../util/avatar.ts';

const LOGGER = getLogger('podmates.ts');

/**
 * People's public profiles. Users can only read their own row, so these go through `admin`, which
 * is why the ids must come from rows the caller can see (a pod membership, a connection, a group) and
 * only the fields podmates may see are selected: never gender, energy, neighborhood, phone or birthdate itself.
 */
export async function podmates(
  auth: AuthLocals,
  memberIds: string[],
  now: Date,
): Promise<Podmate[]> {
  if (memberIds.length === 0) return [];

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
