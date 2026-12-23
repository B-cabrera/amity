import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';

type Call = { method: string; args: unknown[] };

/** Records every Drizzle query chain; awaiting one resolves to the next entry of `results`. */
export function fakeDb(results: unknown[][] = []) {
  const queue = [...results];
  const queries: Call[][] = [];

  const startQuery = (first: Call) => {
    const calls = [first];
    queries.push(calls);

    const chain: object = new Proxy(
      {},
      {
        get(_, prop) {
          if (prop === 'then') {
            const result = queue.shift() ?? [];
            return (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
              Promise.resolve(result).then(resolve, reject);
          }
          return (...args: unknown[]) => {
            calls.push({ method: String(prop), args });
            return chain;
          };
        },
      },
    );
    return chain;
  };

  const db = new Proxy(
    {},
    {
      get:
        (_, prop) =>
        (...args: unknown[]) =>
          startQuery({ method: String(prop), args }),
    },
  );

  const argsOf = (index: number, method: string) =>
    queries[index]?.find((call) => call.method === method)?.args;

  return { db, queries, argsOf };
}

const dialect = new PgDialect({ casing: 'snake_case' });

export const toSqlText = (condition: unknown) => dialect.sqlToQuery(condition as SQL).sql;

/** The params a condition sends to Postgres, after drizzle's column encoders run. */
export const toSqlParams = (condition: unknown) => dialect.sqlToQuery(condition as SQL).params;
