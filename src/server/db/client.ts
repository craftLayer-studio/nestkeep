import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * One query API for both drivers. node-postgres and PGlite Drizzle databases share the same
 * query builder surface, so the store is written once against this type.
 */
export type Db = PgliteDatabase<typeof schema>;

export const MIGRATIONS_DIR = path.join(process.cwd(), "src/server/db/migrations");

/** In-memory PGlite with migrations applied. Used by tests. */
export async function createMemoryDb(): Promise<Db> {
  const db = drizzlePglite(new PGlite(), { schema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_DIR });
  return db;
}

export async function openDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const db = drizzlePg(new Pool({ connectionString: url, max: 10 }), { schema });
    await migratePg(db, { migrationsFolder: MIGRATIONS_DIR });
    return db as unknown as Db;
  }
  const dir = path.join(process.cwd(), ".data/pglite");
  mkdirSync(dir, { recursive: true });
  const db = drizzlePglite(new PGlite(dir), { schema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_DIR });
  return db;
}

const globalForDb = globalThis as unknown as { __nestkeepDb?: Promise<Db> };

/** The app database: Postgres when DATABASE_URL is set, else a PGlite file DB at ./.data/pglite. */
export function getDb(): Promise<Db> {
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
