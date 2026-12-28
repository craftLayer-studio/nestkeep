import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { tenancies } from "../db/schema";
import { notFound } from "../errors";

/**
 * Read a stay and hold its row until the transaction ends. Everything that changes the money or status
 * of a stay (payments, notice, deposit, settlement) takes this lock first and then reads what it decides on,
 * so two taps cannot both act on the same reading.
 */
export async function lockTenancy(tx: Db, orgId: string, tenancyId: string) {
  const [t] = await tx.select().from(tenancies).where(and(eq(tenancies.orgId, orgId), eq(tenancies.id, tenancyId))).for("update");
  if (!t) throw notFound("Tenancy");
  return t;
}
