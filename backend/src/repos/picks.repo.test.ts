import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { ProfileResponse } from '@amity/validation';
import { saveInterests, saveTraits } from './picks.repo.ts';
import { getProfile } from './user.repo.ts';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';

const state = vi.hoisted(() => ({ db: {} as object, transactions: 0 }));

vi.mock('../db/index.ts', () => ({
  get admin() {
    // runs the transaction's work against the same recording fake
    return new Proxy(state.db, {
      get: (target, prop) =>
        prop === 'transaction'
          ? (work: (tx: object) => unknown) => {
              state.transactions += 1;
              return work(target);
            }
          : Reflect.get(target, prop),
    });
  },
}));
vi.mock('./user.repo.ts');

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };
const profile = { id: 'user-123' } as ProfileResponse;

let db: ReturnType<typeof fakeDb>;
const useDb = (...results: unknown[][]) => {
  db = fakeDb(results);
  state.db = db.db;
};
const methodsOf = (index: number) => db.queries[index]?.map((call) => call.method);

beforeEach(() => {
  state.transactions = 0;
  vi.mocked(getProfile).mockResolvedValue(profile);
});

describe('saveInterests', () => {
  const picks = { interests: ['coffee', 'hiking', 'trivia'] };

  it('replaces the caller’s interests in one transaction and returns the profile', async () => {
    useDb([{ id: 4 }, { id: 9 }, { id: 12 }]);

    expect(await saveInterests(auth, picks)).toBe(profile);

    expect(state.transactions).toBe(1);
    expect(methodsOf(0)?.[0]).toBe('select');
    expect(toSqlText(db.argsOf(0, 'where')?.[0])).toBe(
      '("interests"."slug" in ($1, $2, $3) and "interests"."active" = $4)',
    );
    expect(methodsOf(1)?.[0]).toBe('delete');
    expect(toSqlText(db.argsOf(1, 'where')?.[0])).toBe('"user_interests"."user_id" = $1');
    expect(methodsOf(2)?.[0]).toBe('insert');
    expect(db.argsOf(2, 'values')?.[0]).toEqual([
      { userId: 'user-123', interestId: 4 },
      { userId: 'user-123', interestId: 9 },
      { userId: 'user-123', interestId: 12 },
    ]);
    expect(getProfile).toHaveBeenCalledWith(auth);
  });

  it('writes nothing when a slug is unknown or retired', async () => {
    useDb([{ id: 4 }, { id: 9 }]);

    await expect(saveInterests(auth, picks)).rejects.toMatchObject({
      status: 400,
      message: "Some of those interests aren't available. Please pick again.",
    });
    expect(db.queries).toHaveLength(1);
    expect(getProfile).not.toHaveBeenCalled();
  });
});

describe('saveTraits', () => {
  const picks = { energy: 'warm_up' as const, traits: ['chill', 'funny'] };

  it('sets energy and replaces the caller’s traits in one transaction', async () => {
    useDb([{ id: 2 }, { id: 5 }], [{ id: 'user-123' }]);

    expect(await saveTraits(auth, picks)).toBe(profile);

    expect(state.transactions).toBe(1);
    expect(toSqlText(db.argsOf(0, 'where')?.[0])).toBe('"traits"."slug" in ($1, $2)');
    expect(methodsOf(1)?.[0]).toBe('update');
    expect(db.argsOf(1, 'set')?.[0]).toEqual({ energy: 'warm_up' });
    expect(toSqlText(db.argsOf(1, 'where')?.[0])).toBe('"users"."id" = $1');
    expect(methodsOf(2)?.[0]).toBe('delete');
    expect(toSqlText(db.argsOf(2, 'where')?.[0])).toBe('"user_traits"."user_id" = $1');
    expect(db.argsOf(3, 'values')?.[0]).toEqual([
      { userId: 'user-123', traitId: 2 },
      { userId: 'user-123', traitId: 5 },
    ]);
  });

  it('writes nothing when a trait slug is unknown', async () => {
    useDb([{ id: 2 }]);

    await expect(saveTraits(auth, picks)).rejects.toMatchObject({
      status: 400,
      message: "Some of those traits aren't available. Please pick again.",
    });
    expect(db.queries).toHaveLength(1);
  });

  it('answers 404 when the user row is gone', async () => {
    useDb([{ id: 2 }, { id: 5 }], []);

    await expect(saveTraits(auth, picks)).rejects.toMatchObject({ status: 404 });
    expect(db.queries).toHaveLength(2);
  });
});
