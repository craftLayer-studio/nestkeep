import { and, asc, eq } from "drizzle-orm";
import { LandingView } from "@/components/LandingView";
import { getDb } from "@/server/db/client";
import { orgs, qrCodes } from "@/server/db/schema";
import { isDemoMode } from "@/server/config";

export const dynamic = "force-dynamic";

/** Public landing page with links into the demo business. */
export default async function Home() {
  const db = await getDb();
  const [demo] = await db.select().from(orgs).where(eq(orgs.isDemo, true)).limit(1);
  let links: { room: string | null; gate: string | null; join: string | null } = { room: null, gate: null, join: null };
  if (demo && isDemoMode()) {
    const qrs = await db.select().from(qrCodes).where(and(eq(qrCodes.orgId, demo.id))).orderBy(asc(qrCodes.createdAt));
    links = {
      room: qrs.find((q) => q.kind === "room") ? `/q/${qrs.find((q) => q.kind === "room")!.token}` : null,
      gate: qrs.find((q) => q.kind === "common" && q.label.includes("gate")) ? `/q/${qrs.find((q) => q.kind === "common" && q.label.includes("gate"))!.token}` : null,
      join: qrs.find((q) => q.kind === "join") ? `/join/${qrs.find((q) => q.kind === "join")!.token}` : null,
    };
  }
  return <LandingView demo={links} />;
}
