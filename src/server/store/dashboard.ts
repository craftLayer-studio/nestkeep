import { and, count, eq, inArray, ne } from "drizzle-orm";
import { addDays, depositDue, formatDate, formatINR, formatMonth, monthOf, slaBreached, summarizeCollection, type IsoDate, type TicketCategory } from "@/domain";
import { messenger } from "../adapters/messaging";
import type { Db } from "../db/client";
import { residents, staffUsers, tenancies, tickets } from "../db/schema";
import { bedBoard, boardSummary } from "./inventory";
import { outboxStats } from "./outbox";
import { ensureInvoices, monthLedger, openBalances } from "./rent";

/** Everything the owner sees on the home screen. */
export async function ownerDashboard(db: Db, orgId: string, today: IsoDate, now = Date.now()) {
  const month = monthOf(today);
  await ensureInvoices(db, orgId, month);
  const board = await bedBoard(db, orgId, today);
  const occupancy = boardSummary(board);
  const ledger = await monthLedger(db, orgId, month, today);
  const collection = summarizeCollection(ledger.map((r) => r.view));
  const open = await openBalances(db, orgId, today);
  const defaulters = open
    .filter((r) => r.view.status === "overdue")
    .sort((a, b) => b.view.balance - a.view.balance)
    .slice(0, 10);
  const totalOverdue = open.filter((r) => r.view.status === "overdue").reduce((s, r) => s + r.view.balance, 0);

  const openTickets = await db.select().from(tickets).where(and(eq(tickets.orgId, orgId), inArray(tickets.status, ["open", "in_progress"])));
  const breached = openTickets.filter((t) => slaBreached(t.category as TicketCategory, t.createdAt.getTime(), t.status, now)).length;

  const live = await db.select().from(tenancies).where(and(eq(tenancies.orgId, orgId), ne(tenancies.status, "ended")));
  const horizon = addDays(today, 30);
  const notices = board
    .flatMap((p) => p.rooms.flatMap((r) => r.beds.map((b) => ({ ...b, room: r.number, propertyName: p.name }))))
    .filter((b) => b.status === "notice" && b.expectedExit && b.expectedExit <= horizon)
    .sort((a, b) => (a.expectedExit! < b.expectedExit! ? -1 : 1));
  const depositsHeld = live.reduce((s, t) => s + t.depositPaid, 0);
  const depositsDue = live.reduce((s, t) => s + depositDue(t.deposit, t.depositPaid), 0);

  const [applicants] = await db.select({ n: count() }).from(residents).where(and(eq(residents.orgId, orgId), eq(residents.status, "applicant")));
  const activeResidents = await db
    .select({ police: residents.policeStatus })
    .from(residents)
    .where(and(eq(residents.orgId, orgId), eq(residents.status, "active")));
  const verified = activeResidents.filter((r) => r.police === "verified").length;

  const messages = await outboxStats(db, orgId, new Date(now - 30 * 86_400_000));

  return {
    month,
    occupancy,
    collection,
    totalOverdue,
    defaulters,
    openTickets: openTickets.length,
    breachedTickets: breached,
    notices,
    depositsHeld,
    depositsDue,
    applicants: Number(applicants?.n ?? 0),
    police: { verified, total: activeResidents.length },
    messages,
  };
}

/** WhatsApp daily digest to the owner (simulated): rent, overdue, complaints, notices, vacancies. */
export async function sendOwnerDigest(db: Db, orgId: string, today: IsoDate, now = Date.now()) {
  const d = await ownerDashboard(db, orgId, today, now);
  const owners = await db.select().from(staffUsers).where(and(eq(staffUsers.orgId, orgId), eq(staffUsers.role, "owner")));
  const body = [
    `NestKeep daily digest, ${formatDate(today)}`,
    `Beds: ${d.occupancy.occupancyPct}% full, ${d.occupancy.counts.vacant} vacant, ${d.notices.length} leaving in 30 days`,
    `Rent ${formatMonth(d.month)}: ${formatINR(d.collection.collected)} of ${formatINR(d.collection.billed)} collected; ${formatINR(d.totalOverdue)} overdue from ${d.defaulters.length} residents`,
    `Complaints: ${d.openTickets} open${d.breachedTickets ? `, ${d.breachedTickets} past SLA` : ""}`,
    d.applicants ? `${d.applicants} new applicants waiting for a bed` : "",
  ]
    .filter(Boolean)
    .join("\n");
  for (const o of owners) {
    await messenger().send(db, {
      orgId,
      toPhone: o.phone,
      kind: "service",
      template: "owner_digest",
      body,
      dedupeKey: `digest:${o.id}:${today}`,
      // Staff messages about their own business are operational, not resident marketing.
      consent: { service: true, marketing: false },
    });
  }
  return { body };
}
