import { and, desc, eq, inArray } from "drizzle-orm";
import {
  CATEGORY_LABELS,
  normalizeIndianPhone,
  TICKET_CATEGORIES,
  TICKET_STATUS_LABELS,
  transitionTicket,
  InvalidTicketTransition,
  type TicketCategory,
  type TicketStatus,
} from "@/domain";
import type { Db } from "../db/client";
import { properties, residents, rooms, tickets } from "../db/schema";
import { badRequest, notFound } from "../errors";
import { newId } from "../ids";
import { resolveQr } from "./inventory";
import { notifyResident } from "./notify";

export type Ticket = typeof tickets.$inferSelect;

/** Public: raise a complaint from a room or common-area QR. */
export async function createTicket(
  db: Db,
  qrToken: string,
  input: { category: string; description: string; name: string; phone?: string },
  now = Date.now(),
) {
  const hit = await resolveQr(db, qrToken);
  if (!hit || hit.qr.kind === "join") throw notFound("QR code");
  if (!TICKET_CATEGORIES.includes(input.category as TicketCategory)) throw badRequest("Pick a category");
  const description = input.description.trim();
  if (description.length < 3 || description.length > 1000) throw badRequest("Describe the problem in a few words (up to 1000 characters)");
  if (!input.name.trim()) throw badRequest("Your name is required");
  let phone: string | null = null;
  if (input.phone) {
    phone = normalizeIndianPhone(input.phone);
    if (!phone) throw badRequest("Enter a valid 10-digit mobile number, or leave it empty");
  }
  let residentId: string | null = null;
  if (phone) {
    const [r] = await db.select({ id: residents.id }).from(residents).where(and(eq(residents.orgId, hit.qr.orgId), eq(residents.phone, phone)));
    residentId = r?.id ?? null;
  }
  const [t] = await db
    .insert(tickets)
    .values({
      id: newId(),
      orgId: hit.qr.orgId,
      propertyId: hit.property.id,
      roomId: hit.room?.id ?? null,
      qrLabel: hit.qr.label,
      residentId,
      reporterName: input.name.trim(),
      reporterPhone: phone,
      category: input.category,
      description,
      status: "open",
      createdAt: new Date(now),
    })
    .returning();
  return { id: t.id, ref: t.id.slice(0, 6).toUpperCase(), status: t.status };
}

export async function listTickets(db: Db, orgId: string, statuses?: TicketStatus[]) {
  return db
    .select({ t: tickets, propertyName: properties.name, room: rooms.number })
    .from(tickets)
    .innerJoin(properties, eq(properties.id, tickets.propertyId))
    .leftJoin(rooms, eq(rooms.id, tickets.roomId))
    .where(statuses?.length ? and(eq(tickets.orgId, orgId), inArray(tickets.status, statuses)) : eq(tickets.orgId, orgId))
    .orderBy(desc(tickets.createdAt));
}

export async function updateTicket(db: Db, orgId: string, ticketId: string, input: { status?: TicketStatus; assignee?: string }, now = Date.now()) {
  const { t, patch, updated } = await db.transaction(async (tx) => {
    const [t] = await tx.select().from(tickets).where(and(eq(tickets.orgId, orgId), eq(tickets.id, ticketId))).for("update");
    if (!t) throw notFound("Ticket");
    const patch: Partial<Ticket> = {};
    if (input.status && input.status !== t.status) {
      try {
        patch.status = transitionTicket(t.status, input.status);
      } catch (e) {
        if (e instanceof InvalidTicketTransition) throw badRequest(e.message);
        throw e;
      }
      patch.resolvedAt = input.status === "resolved" ? new Date(now) : input.status === "open" ? null : t.resolvedAt;
    }
    if (input.assignee !== undefined) patch.assignee = input.assignee.trim() || null;
    if (!Object.keys(patch).length) return { t, patch, updated: t };
    const [updated] = await tx.update(tickets).set(patch).where(eq(tickets.id, t.id)).returning();
    return { t, patch, updated };
  });
  if (patch.status === "resolved" && t.residentId) {
    const [r] = await db.select().from(residents).where(eq(residents.id, t.residentId));
    if (r) {
      await notifyResident(db, r, {
        kind: "service",
        template: "ticket_resolved",
        body: `Your ${CATEGORY_LABELS[t.category as TicketCategory] ?? t.category} complaint (${t.qrLabel}) is marked ${TICKET_STATUS_LABELS.resolved}. If it is not fixed, raise it again from the QR code or tell the warden.`,
      });
    }
  }
  return updated;
}

export async function residentTickets(db: Db, orgId: string, residentId: string) {
  return db
    .select()
    .from(tickets)
    .where(and(eq(tickets.orgId, orgId), eq(tickets.residentId, residentId)))
    .orderBy(desc(tickets.createdAt))
    .limit(20);
}
