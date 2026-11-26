import { and, count, desc, eq, gte } from "drizzle-orm";
import type { Db } from "../db/client";
import { outbox, residents } from "../db/schema";
import { badRequest } from "../errors";
import { notifyResident } from "./notify";

export async function listOutbox(db: Db, orgId: string, limit = 100) {
  return db
    .select({ m: outbox, residentName: residents.name })
    .from(outbox)
    .leftJoin(residents, eq(residents.id, outbox.residentId))
    .where(eq(outbox.orgId, orgId))
    .orderBy(desc(outbox.createdAt))
    .limit(limit);
}

export async function outboxStats(db: Db, orgId: string, since: Date) {
  const rows = await db
    .select({ kind: outbox.kind, status: outbox.status, n: count() })
    .from(outbox)
    .where(and(eq(outbox.orgId, orgId), gte(outbox.createdAt, since)))
    .groupBy(outbox.kind, outbox.status);
  const get = (kind: string, status: string) => Number(rows.find((r) => r.kind === kind && r.status === status)?.n ?? 0);
  return {
    serviceSent: get("service", "sent"),
    serviceSkipped: get("service", "skipped"),
    marketingSent: get("marketing", "sent"),
    marketingSkipped: get("marketing", "skipped"),
  };
}

/**
 * Owner sends an offer or announcement to current residents. Marketing goes only to people who
 * opted in; everyone else gets a "skipped" outbox row so the owner sees why.
 */
export async function sendOffer(db: Db, orgId: string, text: string) {
  const body = text.trim();
  if (body.length < 5 || body.length > 500) throw badRequest("Message must be 5 to 500 characters");
  const people = await db.select().from(residents).where(and(eq(residents.orgId, orgId), eq(residents.status, "active")));
  const result = { sent: 0, skipped: 0 };
  const batch = `offer:${Date.now()}`;
  for (const r of people) {
    const res = await notifyResident(db, r, { kind: "marketing", template: "offer", body, dedupeKey: `${batch}:${r.id}` });
    if (res.status === "sent") result.sent++;
    else result.skipped++;
  }
  return result;
}
