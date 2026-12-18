import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { getCatalog } from './catalog.repo.ts';
import { interests } from '../db/schema.ts';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';

const state = vi.hoisted(() => ({ rls: {} as object, admin: {} as object }));

vi.mock('../db/index.ts', () => ({
  get admin() {
    return state.admin;
  },
  dbAs: () => ({ rls: (work: (tx: object) => unknown) => work(state.rls) }),
}));

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };

let rls: ReturnType<typeof fakeDb>;
let admin: ReturnType<typeof fakeDb>;

beforeEach(() => {
  rls = fakeDb([
    [
      { id: 1, slug: 'food', name: 'Food & drink', emoji: '🍜' },
      { id: 2, slug: 'outdoors', name: 'Outdoors', emoji: '🥾' },
      { id: 3, slug: 'retired', name: 'Retired', emoji: '🗄️' },
    ],
    [
      { slug: 'chill', name: 'Chill' },
      { slug: 'funny', name: 'Funny' },
    ],
  ]);
  // already in popularity order, as the query returns them
  admin = fakeDb([
    [
      { slug: 'hiking', name: 'Hiking', categoryId: 2 },
      { slug: 'coffee', name: 'Coffee', categoryId: 1 },
      { slug: 'climbing', name: 'Climbing', categoryId: 2 },
      { slug: 'ramen', name: 'Ramen', categoryId: 1 },
    ],
  ]);
  state.rls = rls.db;
  state.admin = admin.db;
});

describe('getCatalog', () => {
  it('groups interests under their categories, keeping the query’s popularity order', async () => {
    expect(await getCatalog(auth)).toEqual({
      categories: [
        {
          slug: 'food',
          name: 'Food & drink',
          emoji: '🍜',
          interests: [
            { slug: 'coffee', name: 'Coffee' },
            { slug: 'ramen', name: 'Ramen' },
          ],
        },
        {
          slug: 'outdoors',
          name: 'Outdoors',
          emoji: '🥾',
          interests: [
            { slug: 'hiking', name: 'Hiking' },
            { slug: 'climbing', name: 'Climbing' },
          ],
        },
      ],
      traits: [
        { slug: 'chill', name: 'Chill' },
        { slug: 'funny', name: 'Funny' },
      ],
    });
  });

  it('reads categories and traits in their sort order', async () => {
    await getCatalog(auth);

    expect(toSqlText(rls.argsOf(0, 'orderBy')?.[0])).toBe('"interest_categories"."sort_order" asc');
    expect(toSqlText(rls.argsOf(1, 'orderBy')?.[0])).toBe('"traits"."sort_order" asc');
  });

  it('counts picks for all interests in one query, most picked first, then sort order', async () => {
    await getCatalog(auth);

    expect(admin.queries).toHaveLength(1);
    expect(toSqlText(admin.argsOf(0, 'leftJoin')?.[1])).toBe(
      '"user_interests"."interest_id" = "interests"."id"',
    );
    expect(toSqlText(admin.argsOf(0, 'where')?.[0])).toBe('"interests"."active" = $1');
    expect(admin.argsOf(0, 'groupBy')).toEqual([interests.id]);
    const [byPicks, bySortOrder] = admin.argsOf(0, 'orderBy') ?? [];
    expect(toSqlText(byPicks)).toBe('count("user_interests"."user_id") desc');
    expect(toSqlText(bySortOrder)).toBe('"interests"."sort_order" asc');
  });

  it('leaves out a category with no active interests', async () => {
    const { categories } = await getCatalog(auth);

    expect(categories.map((c) => c.slug)).not.toContain('retired');
  });
});
