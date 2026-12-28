import { and, desc, eq, gte, isNull, or } from "drizzle-orm";
import { istMidnight, normalizeIndianPhone, NOTICE_VERSION, type IsoDate } from "@/domain";
import type { Db } from "../db/client";
import { beds, properties, residents, rooms, tenancies, visitors } from "../db/schema";
import { badRequest, notFound } from "../errors";
import { newId } from "../ids";
import { resolveQr } from "./inventory";
import { notifyResident } from "./notify";

/** Public: a visitor signs in at the gate QR. A WhatsApp message to the host is prepared (simulated). */
export async function logVisitor(
  db: Db,
  qrToken: string,
  input: { name: string; phone: string; purpose: string; hostRoom: string; acceptNotice: boolean },
  now = Date.now(),
) {
  const hit = await resolveQr(db, qrToken);
  if (!hit || hit.qr.kind === "join") throw notFound("QR code");
  const phone = normalizeIndianPhone(input.phone);
  if (!phone) throw badRequest("Enter a valid 10-digit mobile number");
  if (!input.name.trim()) throw badRequest("Your name is required");
  if (!input.purpose.trim() || input.purpose.length > 200) throw badRequest("Purpose is required");
  if (!input.acceptNotice) throw badRequest("Please accept the visitor notice");
  const hostRoom = (hit.room?.number ?? input.hostRoom).trim();
  if (!hostRoom) throw badRequest("Which room are you visiting?");

  const [room] = await db.select().from(rooms).where(and(eq(rooms.propertyId, hit.property.id), eq(rooms.number, hostRoom)));
  if (!room) throw badRequest(`Room ${hostRoom} not found at ${hit.property.name}`);
  const hosts = await db
    .select({ r: residents })
    .from(tenancies)
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(residents, eq(residents.id, tenancies.residentId))
    .where(and(eq(beds.roomId, room.id), or(eq(tenancies.status, "active"), eq(tenancies.status, "notice"))));

  const [v] = await db
    .insert(visitors)
    .values({
      id: newId(),
      orgId: hit.qr.orgId,
      propertyId: hit.property.id,
      hostResidentId: hosts[0]?.r.id ?? null,
      hostRoom,
      name: input.name.trim(),
      phone,
      purpose: input.purpose.trim(),
      noticeVersion: NOTICE_VERSION,
      inAt: new Date(now),
    })
    .returning();
  for (const h of hosts) {
    await notifyResident(db, h.r, { kind: "service", template: "visitor_in", body: `Visitor at the gate for room ${hostRoom}: ${v.name} (${v.purpose}).` });
  }
  return { id: v.id };
}

export async function listVisitors(db: Db, orgId: string, since: IsoDate) {
  return db
    .select({ v: visitors, propertyName: properties.name, hostName: residents.name })
    .from(visitors)
    .innerJoin(properties, eq(properties.id, visitors.propertyId))
    .leftJoin(residents, eq(residents.id, visitors.hostResidentId))
    .where(and(eq(visitors.orgId, orgId), or(gte(visitors.inAt, new Date(istMidnight(since))), isNull(visitors.outAt))))
    .orderBy(desc(visitors.inAt));
}

export async function checkOutVisitor(db: Db, orgId: string, visitorId: string, now = Date.now()) {
  return db.transaction(async (tx) => {
    const [v] = await tx.select().from(visitors).where(and(eq(visitors.orgId, orgId), eq(visitors.id, visitorId))).for("update");
    if (!v) throw notFound("Visitor");
    if (v.outAt) throw badRequest("Already checked out");
    const [u] = await tx.update(visitors).set({ outAt: new Date(now) }).where(eq(visitors.id, v.id)).returning();
    return u;
  });
}
