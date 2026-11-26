import { and, count, eq, inArray, ne } from "drizzle-orm";
import { addDays, monthOf, slaBreached, summarizeCollection, type IsoDate, type TicketCategory } from "@/domain";
import type { Db } from "../db/client";
import { residents, tenancies, tickets } from "../db/schema";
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
    applicants: Number(applicants?.n ?? 0),
    police: { verified, total: activeResidents.length },
    messages,
  };
}
