import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { ErrorCode, INTERESTS_MIN, type ProfileResponse } from '@amity/validation';
import { saveLocation } from './location.repo.ts';
import * as userRepo from './user.repo.ts';
import { AmityError } from '../util/AmityError.ts';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';

const state = vi.hoisted(() => ({ db: {} as object }));

vi.mock('../db/index.ts', () => ({
  get admin() {
    return state.db;
  },
}));
vi.mock('./user.repo.ts');

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };
const profile = { id: 'user-123', profileComplete: true } as ProfileResponse;

let db: ReturnType<typeof fakeDb>;
const useDb = (...results: unknown[][]) => {
  db = fakeDb(results);
  state.db = db.db;
};

beforeEach(() => {
  useDb();
  vi.mocked(userRepo.getProfile).mockResolvedValue(profile);
});

describe('saveLocation', () => {
  it('saves the neighborhood, clears the waitlist city, and returns the profile', async () => {
    useDb([{ id: 'user-123' }]);

    expect(await saveLocation(auth, { kind: 'neighborhood', neighborhood: 'ballard' })).toBe(
      profile,
    );

    const [values] = db.argsOf(0, 'set') as [Record<string, unknown>];
    expect(values).toMatchObject({ neighborhood: 'ballard', waitlistCity: null });
    expect(userRepo.getProfile).toHaveBeenCalledWith(auth);
  });

  it('saves a waitlist city and clears the neighborhood', async () => {
    useDb([{ id: 'user-123' }]);

    await saveLocation(auth, { kind: 'waitlist', city: 'Portland' });

    const [values] = db.argsOf(0, 'set') as [Record<string, unknown>];
    expect(values).toMatchObject({ neighborhood: null, waitlistCity: 'Portland' });
  });

  it('keeps the first completion time when the location changes later', async () => {
    useDb([{ id: 'user-123' }]);

    await saveLocation(auth, { kind: 'neighborhood', neighborhood: 'ballard' });

    const [values] = db.argsOf(0, 'set') as [{ profileCompletedAt: unknown }];
    expect(toSqlText(values.profileCompletedAt)).toBe(
      'coalesce("users"."profile_completed_at", now())',
    );
  });

  it('only updates the caller’s own row, and only once every earlier step is done', async () => {
    useDb([{ id: 'user-123' }]);

    await saveLocation(auth, { kind: 'neighborhood', neighborhood: 'ballard' });

    const where = toSqlText(db.argsOf(0, 'where')?.[0]);
    expect(where).toContain('"users"."id" = $1');
    for (const column of ['avatar_path', 'first_name', 'birthdate', 'gender', 'energy']) {
      expect(where).toContain(`"users"."${column}" is not null`);
    }
    expect(where).toContain(
      `(select count(*) from "user_interests" where "user_interests"."user_id" = "users"."id") >= $`,
    );
    expect(where).toContain(
      'exists (select 1 from "user_traits" where "user_traits"."user_id" = "users"."id")',
    );
  });

  it('requires the shared minimum number of interests', async () => {
    useDb([{ id: 'user-123' }]);

    await saveLocation(auth, { kind: 'neighborhood', neighborhood: 'ballard' });

    const condition = db.argsOf(0, 'where')?.[0] as SQL;
    expect(new PgDialect({ casing: 'snake_case' }).sqlToQuery(condition).params).toContain(
      INTERESTS_MIN,
    );
  });

  it('tells the app an earlier step is missing, with a code it can act on', async () => {
    useDb([], [{ id: 'user-123' }]);

    const error = await saveLocation(auth, { kind: 'waitlist', city: 'Portland' }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(AmityError);
    expect(error).toMatchObject({
      status: 400,
      message: 'Finish the earlier steps first.',
      code: ErrorCode.OnboardingIncomplete,
    });
    expect(userRepo.getProfile).not.toHaveBeenCalled();
  });

  it('answers 404 when the user does not exist', async () => {
    useDb([], []);

    const error = await saveLocation(auth, { kind: 'waitlist', city: 'Portland' }).catch(
      (e: unknown) => e,
    );

    expect(error).toMatchObject({ status: 404, message: 'User does not exist.' });
    expect(toSqlText(db.argsOf(1, 'where')?.[0])).toBe('"users"."id" = $1');
  });
});
