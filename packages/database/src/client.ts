import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type Db = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Anything that can run a query: the pool itself or an open transaction. */
export type DbExecutor = Db | Tx;

export interface DbHandle {
  db: Db;
  close(): Promise<void>;
}

export function parsePositiveIntEnv(
  raw: string | undefined,
  fallback: number,
): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

const POOL_MAX = parsePositiveIntEnv(process.env.DATABASE_POOL_MAX, 10);
const STATEMENT_TIMEOUT_MS = parsePositiveIntEnv(
  process.env.DATABASE_STATEMENT_TIMEOUT_MS,
  30_000,
);

export function createDb(url: string, poolMax: number = POOL_MAX): DbHandle {
  const client = postgres(url, {
    max: poolMax,
    connect_timeout: 10,
    idle_timeout: 30,
    max_lifetime: 1800,
    keep_alive: 60,
    connection: {
      statement_timeout: STATEMENT_TIMEOUT_MS,
    },
    onnotice: () => undefined,
  });
  return {
    db: drizzle(client, { schema }),
    close: () => client.end({ timeout: 5 }),
  };
}

function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  return url;
}

let defaultHandle: DbHandle | undefined;

function defaultDbHandle(): DbHandle {
  defaultHandle ??= createDb(requireDatabaseUrl());
  return defaultHandle;
}

// Resolved on first use so importing a service module never needs a URL —
// only touching the database does.
export const db: Db = new Proxy({} as Db, {
  get(_target, property) {
    const target = defaultDbHandle().db;
    const value = Reflect.get(target, property, target);
    return typeof value === 'function' ? value.bind(target) : value;
  },
});

export async function closeDefaultDb(): Promise<void> {
  if (!defaultHandle) return;
  const handle = defaultHandle;
  defaultHandle = undefined;
  await handle.close();
}
