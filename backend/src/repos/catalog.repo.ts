import { asc, count, desc, eq } from 'drizzle-orm';
import type { CatalogResponse } from '@amity/validation';
import { admin, dbAs } from '../db/index.ts';
import { interestCategories, interests, traits, userInterests } from '../db/schema.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';

/** Categories and traits in their set order; interests within a category most popular first. */
export async function getCatalog(auth: AuthLocals): Promise<CatalogResponse> {
  const { categoryRows, traitRows } = await dbAs(auth).rls(async (tx) => ({
    categoryRows: await tx
      .select({
        id: interestCategories.id,
        slug: interestCategories.slug,
        name: interestCategories.name,
        emoji: interestCategories.emoji,
      })
      .from(interestCategories)
      .orderBy(asc(interestCategories.sortOrder)),
    traitRows: await tx
      .select({ slug: traits.slug, name: traits.name })
      .from(traits)
      .orderBy(asc(traits.sortOrder)),
  }));

  // admin, because RLS only lets a user see their own user_interests rows. This query only
  // returns a pick count per interest, never who picked what, so it exposes nothing about anyone.
  const pickCount = count(userInterests.userId);
  const interestRows = await admin
    .select({ slug: interests.slug, name: interests.name, categoryId: interests.categoryId })
    .from(interests)
    .leftJoin(userInterests, eq(userInterests.interestId, interests.id))
    .where(eq(interests.active, true))
    .groupBy(interests.id)
    .orderBy(desc(pickCount), asc(interests.sortOrder));

  const byCategory = Map.groupBy(interestRows, (row) => row.categoryId);

  return {
    categories: categoryRows.flatMap(({ id, ...category }) => {
      const picks = byCategory.get(id) ?? [];
      // a category whose interests are all retired has nothing to pick
      if (picks.length === 0) return [];
      return [{ ...category, interests: picks.map(({ slug, name }) => ({ slug, name })) }];
    }),
    traits: traitRows,
  };
}
