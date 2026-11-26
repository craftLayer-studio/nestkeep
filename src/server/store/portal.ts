import { and, eq } from "drizzle-orm";
import { istDate, planningDays } from "@/domain";
import { qrCodes } from "../db/schema";
import type { Db } from "../db/client";
import { getProperty } from "./inventory";
import { menusFor, residentOptOuts } from "./meals";
import { getOrg } from "./org";
import { residentInvoices } from "./rent";
import { getResidentByToken, type Resident } from "./residents";
import { currentTenancy, tenancyBed } from "./tenancy";
import { residentTickets } from "./tickets";

/** Everything on a resident's private page (opened from their WhatsApp link). */
export async function residentPortal(db: Db, token: string, now = Date.now()) {
  const r = await getResidentByToken(db, token);
  if (!r) return null;
  return portalFor(db, r, now);
}

export async function portalFor(db: Db, r: Resident, now = Date.now()) {
  const today = istDate(now);
  const org = await getOrg(db, r.orgId);
  const property = await getProperty(db, r.orgId, r.propertyId);
  const tenancy = await currentTenancy(db, r.orgId, r.id);
  const bed = tenancy ? await tenancyBed(db, r.orgId, tenancy.bedId) : null;
  const invoices = await residentInvoices(db, r.orgId, r.id, today);
  const days = planningDays(today, 3);
  const menus = await menusFor(db, r.orgId, r.propertyId, days);
  const optOuts = await residentOptOuts(db, r.id, days);
  const tickets = await residentTickets(db, r.orgId, r.id);
  const [roomQr] = bed
    ? await db.select({ token: qrCodes.token }).from(qrCodes).where(and(eq(qrCodes.orgId, r.orgId), eq(qrCodes.roomId, bed.room.id)))
    : [];
  return {
    today,
    org: { name: org.name, isDemo: org.isDemo, dueDay: org.dueDay },
    property: { name: property.name, foodIncluded: property.foodIncluded },
    resident: r,
    tenancy,
    bed: bed ? { room: bed.room.number, label: bed.bed.label } : null,
    invoices,
    days,
    menus,
    optOuts: optOuts.map((o) => `${o.date}:${o.meal}`),
    tickets,
    roomQrToken: roomQr?.token ?? null,
  };
}
