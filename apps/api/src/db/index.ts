import { drizzle as drizzleD1, type DrizzleD1Database } from 'drizzle-orm/d1';
import { drizzle as drizzleBetterSqlite } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

// DrizzleD1Database exposes async-compatible Promise query types, which both
// D1 and better-sqlite3 satisfy when awaited in application code.
export type AppDb = DrizzleD1Database<typeof schema>;

export function createD1Db(d1: D1Database): AppDb {
  return drizzleD1(d1, { schema });
}

export function createSqliteDb(
  sqlite: import('better-sqlite3').Database,
): AppDb {
  return drizzleBetterSqlite(sqlite, { schema }) as unknown as AppDb;
}

export { schema };
