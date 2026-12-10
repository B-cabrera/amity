import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { jwtDecode, JwtPayload } from 'jwt-decode';
import { env } from '../env.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';

export type RlsClaims = JwtPayload & { sub: string; role?: string };

const POOL_SIZE = 5;

// prepare: false because Supabase's transaction pooler can't keep prepared statements
const connect = () =>
  drizzle({
    client: postgres(env.DATABASE_URL, { prepare: false, max: POOL_SIZE }),
    casing: 'snake_case',
  });

export const admin = connect();
const rlsClient = connect();

export type Database = typeof rlsClient;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Runs queries as the caller so row-level security applies, the way Supabase's own API does. */
export function createDrizzle(claims: RlsClaims, client: Pick<Database, 'transaction'>) {
  return {
    rls: <T>(work: (tx: Transaction) => Promise<T>): Promise<T> =>
      client.transaction(async (tx) => {
        await tx.execute(
          sql`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`,
        );
        await tx.execute(sql`select set_config('request.jwt.claim.sub', ${claims.sub}, true)`);
        await tx.execute(sql`set local role authenticated`);

        return await work(tx);
      }),
  };
}

/** Only safe on a token the auth guard already verified with Supabase. */
export function claimsFromVerifiedToken({ user, accessToken }: AuthLocals): RlsClaims {
  const claims = jwtDecode<RlsClaims>(accessToken);

  if (claims.sub !== user.id) {
    throw new Error('Access token does not belong to the verified user');
  }

  return claims;
}

export function dbAs(auth: AuthLocals) {
  return createDrizzle(claimsFromVerifiedToken(auth), rlsClient);
}
