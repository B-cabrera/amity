import { describe, expect, it } from 'vitest';
import { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { User } from '@supabase/supabase-js';
import { claimsFromVerifiedToken, createDrizzle, type Database, type RlsClaims } from './index.ts';
import { jwtWith } from '../../test/fakes.ts';

const dialect = new PgDialect();

async function runRls(claims: RlsClaims) {
  const steps: ({ sql: string; params: unknown[] } | 'work')[] = [];
  const fakeTx = {
    execute: async (query: SQL) => {
      const { sql, params } = dialect.sqlToQuery(query);
      steps.push({ sql, params });
    },
  };
  const fakeClient = {
    transaction: (work: (tx: typeof fakeTx) => unknown) => work(fakeTx),
  } as unknown as Pick<Database, 'transaction'>;

  let workReceived: unknown;
  const result = await createDrizzle(claims, fakeClient).rls(async (tx) => {
    workReceived = tx;
    steps.push('work');
    return 'result';
  });

  return { steps, workReceived, fakeTx, result };
}

describe('RLS helper', () => {
  it('sends claims as parameters, never as SQL text', async () => {
    const hostileSub = "x'; drop table users; --";
    const { steps } = await runRls({ sub: hostileSub, role: 'service_role' });

    for (const step of steps) {
      if (step === 'work') continue;
      expect(step.sql).not.toContain('drop table');
      expect(step.sql).not.toContain('service_role');
    }
    expect(steps[0]).toEqual({
      sql: "select set_config('request.jwt.claims', $1, true)",
      params: [JSON.stringify({ sub: hostileSub, role: 'service_role' })],
    });
    expect(steps[1]).toEqual({
      sql: "select set_config('request.jwt.claim.sub', $1, true)",
      params: [hostileSub],
    });
  });

  it('switches to the authenticated role, whatever the claims say, before any work runs', async () => {
    const { steps } = await runRls({ sub: 'user-123', role: 'service_role' });

    expect(steps).toEqual([
      expect.objectContaining({ sql: "select set_config('request.jwt.claims', $1, true)" }),
      expect.objectContaining({ sql: "select set_config('request.jwt.claim.sub', $1, true)" }),
      { sql: 'set local role authenticated', params: [] },
      'work',
    ]);
  });

  it('runs the work inside that same transaction and returns its result', async () => {
    const { workReceived, fakeTx, result } = await runRls({ sub: 'user-123' });

    expect(workReceived).toBe(fakeTx);
    expect(result).toBe('result');
  });
});

describe('claimsFromVerifiedToken', () => {
  it('returns the claims of the verified token', () => {
    const accessToken = jwtWith({ sub: 'user-123', role: 'authenticated' });

    expect(claimsFromVerifiedToken({ user: { id: 'user-123' } as User, accessToken })).toEqual({
      sub: 'user-123',
      role: 'authenticated',
    });
  });

  it('refuses a token that belongs to someone other than the verified user', () => {
    const accessToken = jwtWith({ sub: 'someone-else' });

    expect(() =>
      claimsFromVerifiedToken({ user: { id: 'user-123' } as User, accessToken }),
    ).toThrow('does not belong');
  });
});
