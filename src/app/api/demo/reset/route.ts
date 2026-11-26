import { getDb } from "@/server/db/client";
import { resetDemo } from "@/server/db/seed";
import { forbidden } from "@/server/errors";
import { handle } from "@/server/http";
import { endSession, requireStaff } from "@/server/session";
import { getOrg } from "@/server/store/org";

/** Reset the demo business to its seed data (demo orgs only). */
export async function POST() {
  return handle(async () => {
    const staff = await requireStaff(["owner"]);
    const db = await getDb();
    const org = await getOrg(db, staff.orgId);
    if (!org.isDemo) throw forbidden("Only the demo business can be reset");
    await resetDemo(db);
    await endSession();
    return { ok: true };
  });
}
