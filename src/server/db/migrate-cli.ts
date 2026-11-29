import { migrate } from "drizzle-orm/node-postgres/migrator";
import { MIGRATIONS_DIR, openPgDb } from "./client";

/** Apply the committed Drizzle SQL migrations to DATABASE_URL (plain Node pg). */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL must be set");
  const { db, pool } = openPgDb(url);
  await migrate(db as never, { migrationsFolder: MIGRATIONS_DIR });
  await pool.end();
  console.log("Migrations applied");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
