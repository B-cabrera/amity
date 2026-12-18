import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { saveAbout } from './about.repo.ts';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';

const state = vi.hoisted(() => ({ db: {} as object }));

vi.mock('../db/index.ts', () => ({
  get admin() {
    return state.db;
  },
  dbAs: () => ({ rls: (work: (tx: object) => unknown) => work(state.db) }),
}));
vi.mock('../db/supabase.ts');

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };
const profileRow = {
  id: 'user-123',
  firstName: 'Sam',
  bio: null,
  avatarPath: null,
  birthdate: '1995-06-01',
  gender: 'woman',
  genderSelfDescribed: null,
  energy: null,
  neighborhood: null,
  waitlistCity: null,
  profileCompletedAt: null,
};
const about = {
  firstName: 'Sam',
  birthdate: '1995-06-01',
  gender: 'woman',
  genderSelfDescribed: '',
  bio: '',
} as const;

let db: ReturnType<typeof fakeDb>;
const useDb = (...results: unknown[][]) => {
  db = fakeDb(results);
  state.db = db.db;
};

beforeEach(() => useDb());

describe('saveAbout', () => {
  it('saves the about fields on the caller’s row, turning empty text into null', async () => {
    useDb([{ id: 'user-123' }], [profileRow]);

    const result = await saveAbout(auth, about);

    expect(db.queries[0]?.[0]?.method).toBe('update');
    expect(db.argsOf(0, 'set')).toEqual([
      {
        firstName: 'Sam',
        birthdate: '1995-06-01',
        gender: 'woman',
        genderSelfDescribed: null,
        bio: null,
      },
    ]);
    expect(result).toMatchObject({ birthdate: '1995-06-01', gender: 'woman' });
  });

  it('keeps the self-described gender and bio when given', async () => {
    useDb([{ id: 'user-123' }], [profileRow]);

    await saveAbout(auth, {
      ...about,
      gender: 'nonbinary',
      genderSelfDescribed: 'genderfluid',
      bio: 'Hiking',
    });

    expect(db.argsOf(0, 'set')).toEqual([
      expect.objectContaining({
        gender: 'nonbinary',
        genderSelfDescribed: 'genderfluid',
        bio: 'Hiking',
      }),
    ]);
  });

  it('does not complete the profile', async () => {
    useDb([{ id: 'user-123' }], [profileRow]);

    await saveAbout(auth, about);

    const [values] = db.argsOf(0, 'set') as [Record<string, unknown>];
    expect(values).not.toHaveProperty('profileCompletedAt');
  });

  it('locks the birthday in the same update: only an unset or identical one can be written', async () => {
    useDb([{ id: 'user-123' }], [profileRow]);

    await saveAbout(auth, about);

    const [where] = db.argsOf(0, 'where') as [unknown];
    expect(toSqlText(where)).toBe(
      '("users"."id" = $1 and ("users"."birthdate" is null or "users"."birthdate" = $2))',
    );
  });

  it('answers 409 when a different birthday is already stored', async () => {
    useDb([], [{ id: 'user-123' }]);

    await expect(saveAbout(auth, { ...about, birthdate: '1990-01-01' })).rejects.toMatchObject({
      status: 409,
      message: "Your birthday can't be changed.",
    });
    expect(db.queries).toHaveLength(2);
  });

  it('answers 404 when the caller has no users row', async () => {
    useDb([], []);

    await expect(saveAbout(auth, about)).rejects.toMatchObject({
      status: 404,
      message: 'User does not exist.',
    });
  });
});
