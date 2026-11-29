import { eq } from "drizzle-orm";
import { openDb } from "./client";
import { orgs } from "./schema";
import { resetDemo, seedDemo } from "./seed";

/**
 * Seed the fictional demo business into DATABASE_URL (or the local PGlite DB). Idempotent: when the
 * demo business already exists it is left alone, so QR codes and links stay valid. Pass --reset to
 * delete and re-create it.
 */
async function main() {
  const db = await openDb();
  if (process.argv.includes("--reset")) {
    const { orgId } = await resetDemo(db);
    console.log(`Re-created demo business ${orgId}`);
  } else {
    const [existing] = await db.select({ id: orgs.id }).from(orgs).where(eq(orgs.isDemo, true)).limit(1);
    if (existing) {
      console.log(`Demo business ${existing.id} already present; nothing to do (use --reset to re-create)`);
    } else {
      const { orgId } = await seedDemo(db);
      console.log(`Seeded demo business ${orgId}`);
    }
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
