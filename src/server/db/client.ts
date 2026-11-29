import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { Pool } from "pg";
import { isWorkers, workerEnv } from "../runtime";
import { MIGRATIONS_DIR } from "./migrations-dir";
import * as schema from "./schema";

/**
 * One query API for both drivers. node-postgres and PGlite Drizzle databases share the same
 * query builder surface, so the store is written once against this type.
 */
export type Db = PgliteDatabase<typeof schema>;

export { MIGRATIONS_DIR };

/** Plain Node Postgres pool for DATABASE_URL. Does not migrate. */
export function openPgDb(url: string): { db: Db; pool: Pool } {
  const pool = new Pool({ connectionString: url, max: 10 });
  return { db: drizzlePg(pool, { schema }) as unknown as Db, pool };
}

/** Postgres when DATABASE_URL is set, else the PGlite file DB at ./.data/pglite. Migrations applied. */
export async function openDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { db } = openPgDb(url);
    await migratePg(db as never, { migrationsFolder: MIGRATIONS_DIR });
    return db;
  }
  const { openFileDb } = await import("./pglite");
  return (await openFileDb()) as Db;
}

/**
 * Cloudflare Workers: a fresh pg pool through Hyperdrive for each request (Hyperdrive pools the
 * real connections; I/O objects must not be shared across requests). Memoised per request on the
 * execution context. No idle timer. Migrations and seeding are run ahead of time by `pnpm db:migrate`
 * and `pnpm db:seed`, since Workers have no filesystem to read migration files from.
 */
const perRequest = new WeakMap<object, Db>();
function workersDb(): Db {
  const { env, ctx } = workerEnv();
  let db = perRequest.get(ctx);
  if (!db) {
    const pool = new Pool({ connectionString: env.HYPERDRIVE.connectionString, max: 5, idleTimeoutMillis: 0 });
    db = drizzlePg(pool, { schema }) as unknown as Db;
    perRequest.set(ctx, db);
  }
  return db;
}

const globalForDb = globalThis as unknown as { __nestkeepDb?: Promise<Db> };

/** The app database: Hyperdrive on Workers, Postgres when DATABASE_URL is set, else a PGlite file DB. */
export function getDb(): Promise<Db> {
  if (isWorkers()) return Promise.resolve(workersDb());
  if (!globalForDb.__nestkeepDb) {
    globalForDb.__nestkeepDb = openDb().then(async (db) => {
      const { ensureSeeded } = await import("./seed");
      await ensureSeeded(db);
      return db;
    });
    globalForDb.__nestkeepDb.catch(() => {
      globalForDb.__nestkeepDb = undefined;
    });
  }
  return globalForDb.__nestkeepDb;
}

export { schema };
