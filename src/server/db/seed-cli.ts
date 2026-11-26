import { openDb } from "./client";
import { resetDemo } from "./seed";

async function main() {
  const db = await openDb();
  const { orgId } = await resetDemo(db);
  console.log(`Seeded demo business ${orgId}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
