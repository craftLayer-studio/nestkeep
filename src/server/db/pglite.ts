import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";
import { MIGRATIONS_DIR } from "./migrations-dir";

/**
 * PGlite databases for dev and tests. Never imported on Cloudflare Workers: client.ts loads this
 * module through a dynamic import that the Cloudflare build aliases away (see next.config.ts).
 */

/** In-memory PGlite with migrations applied. Used by tests. */
export async function createMemoryDb(): Promise<PgliteDatabase<typeof schema>> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return db;
}

/** PGlite file database at ./.data/pglite, migrated. */
export async function openFileDb(): Promise<PgliteDatabase<typeof schema>> {
  const dir = path.join(process.cwd(), ".data/pglite");
  mkdirSync(dir, { recursive: true });
  const db = drizzle(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return db;
}
