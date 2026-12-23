import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';
import { registerPushToken, removePushToken, removeTokens, tokensFor } from './pushTokens.repo.ts';

const state = vi.hoisted(() => ({ db: {} as object }));
vi.mock('../db/index.ts', () => ({
  get admin() {
    return state.db;
  },
}));

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };
const TOKEN = 'ExponentPushToken[AbCdEf0123456789]';
const NOW = new Date('2026-12-23T08:00:00Z');

let db: ReturnType<typeof fakeDb>;
beforeEach(() => {
  db = fakeDb([[]]);
  state.db = db.db;
});

describe('registerPushToken', () => {
  it('upserts the token onto the caller, moving it from any other account', async () => {
    await registerPushToken(auth, { token: TOKEN, platform: 'ios' }, NOW);

    expect(db.argsOf(0, 'values')).toEqual([
      { token: TOKEN, userId: 'user-123', platform: 'ios', updatedAt: NOW },
    ]);
    const [conflict] = db.argsOf(0, 'onConflictDoUpdate') as [{ set: unknown }];
    expect(conflict.set).toEqual({ userId: 'user-123', platform: 'ios', updatedAt: NOW });
  });
});

describe('removePushToken', () => {
  it('only deletes the token when it belongs to the caller', async () => {
    await removePushToken(auth, { token: TOKEN });

    expect(toSqlText(db.argsOf(0, 'where')?.[0])).toBe(
      '("push_tokens"."token" = $1 and "push_tokens"."user_id" = $2)',
    );
  });
});

describe('tokensFor and removeTokens', () => {
  it('skip the query when there is nothing to look up or delete', async () => {
    expect(await tokensFor(db.db as never, [])).toEqual([]);
    await removeTokens(db.db as never, []);

    expect(db.queries).toHaveLength(0);
  });
});
