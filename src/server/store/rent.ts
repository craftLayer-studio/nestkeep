import { and, asc, desc, eq, inArray, lte, ne } from "drizzle-orm";
import {
  checkPayment,
  dueDateFor,
  formatDate,
  formatINR,
  formatMonth,
  invoiceView,
  isIsoDate,
  monthOf,
  reminderStage,
  reminderText,
  type InvoiceView,
  type IsoDate,
  type MonthKey,
} from "@/domain";
import { upiIntentLinks } from "../adapters/payments";
import type { Db } from "../db/client";
import { beds, invoices, payments, properties, residents, rooms, tenancies } from "../db/schema";
import { badRequest, notFound, StoreError } from "../errors";
import { newId } from "../ids";
import { lockTenancy } from "./locks";
import { getOrg, lateFeeRule, type Org } from "./org";
import { notifyResident, portalUrl } from "./notify";

export type Invoice = typeof invoices.$inferSelect;

/** Create this month's invoice for every live tenancy that does not have one yet. Idempotent. */
export async function ensureInvoices(db: Db, orgId: string, month: MonthKey): Promise<number> {
  const org = await getOrg(db, orgId);
  const monthEnd = dueDateFor(month, 31);
  const live = await db
    .select()
    .from(tenancies)
    .where(and(eq(tenancies.orgId, orgId), ne(tenancies.status, "ended"), lte(tenancies.startDate, monthEnd)));
  if (!live.length) return 0;
  const have = await db
    .select({ tenancyId: invoices.tenancyId })
    .from(invoices)
    .where(and(eq(invoices.orgId, orgId), eq(invoices.month, month), inArray(invoices.tenancyId, live.map((t) => t.id))));
  const haveSet = new Set(have.map((h) => h.tenancyId));
  const rows = live
    .filter((t) => !haveSet.has(t.id))
    .filter((t) => !t.expectedExit || monthOf(t.expectedExit) >= month)
    .map((t) => {
      const regular = dueDateFor(month, org.dueDay);
      // First month: due on the move-in day when that is after the usual due day.
      const dueDate = monthOf(t.startDate) === month && t.startDate > regular ? t.startDate : regular;
      return { id: newId(), orgId, tenancyId: t.id, month, dueDate, rent: t.rent };
    });
  if (rows.length) await db.insert(invoices).values(rows).onConflictDoNothing();
  return rows.length;
}

export interface LedgerRow {
  invoice: Invoice;
  view: InvoiceView;
  resident: { id: string; name: string; phone: string; portalToken: string };
  room: string;
  bed: string;
  propertyName: string;
  payLink: string | null;
}

function payLinkFor(org: Org, inv: Invoice, balance: number, residentName: string): string | null {
  if (balance <= 0) return null;
  return upiIntentLinks.rentLink({
    vpa: org.upiVpa,
    payeeName: org.payeeName,
    amount: balance,
    note: `Rent ${formatMonth(inv.month)} ${residentName}`.slice(0, 60),
    reference: `NK${inv.id.replace(/-/g, "").slice(0, 16)}`,
  });
}

async function ledgerRows(db: Db, org: Org, where: ReturnType<typeof and>, today: IsoDate): Promise<LedgerRow[]> {
  const rows = await db
    .select({ invoice: invoices, resident: residents, room: rooms.number, bed: beds.label, propertyName: properties.name })
    .from(invoices)
    .innerJoin(tenancies, eq(tenancies.id, invoices.tenancyId))
    .innerJoin(residents, eq(residents.id, tenancies.residentId))
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .innerJoin(properties, eq(properties.id, rooms.propertyId))
    .where(where)
    .orderBy(desc(invoices.month), asc(properties.name), asc(rooms.number), asc(beds.label));
  const ids = rows.map((r) => r.invoice.id);
  const pays = ids.length ? await db.select().from(payments).where(and(eq(payments.orgId, org.id), inArray(payments.invoiceId, ids))) : [];
  const rule = lateFeeRule(org);
  return rows.map((r) => {
    const view = invoiceView(
      r.invoice,
      pays.filter((p) => p.invoiceId === r.invoice.id),
      today,
      rule,
    );
    return {
      invoice: r.invoice,
      view,
      resident: { id: r.resident.id, name: r.resident.name, phone: r.resident.phone, portalToken: r.resident.portalToken },
      room: r.room,
      bed: r.bed,
      propertyName: r.propertyName,
      payLink: payLinkFor(org, r.invoice, view.balance, r.resident.name),
    };
  });
}

export async function monthLedger(db: Db, orgId: string, month: MonthKey, today: IsoDate) {
  const org = await getOrg(db, orgId);
  return ledgerRows(db, org, and(eq(invoices.orgId, orgId), eq(invoices.month, month)), today);
}

/** All invoices with money still owed, any month (defaulters list). */
export async function openBalances(db: Db, orgId: string, today: IsoDate) {
  const org = await getOrg(db, orgId);
  const rows = await ledgerRows(db, org, and(eq(invoices.orgId, orgId)), today);
  return rows.filter((r) => r.view.balance > 0);
}

export async function tenancyLedger(db: Db, orgId: string, tenancyId: string, today: IsoDate) {
  const org = await getOrg(db, orgId);
  return ledgerRows(db, org, and(eq(invoices.orgId, orgId), eq(invoices.tenancyId, tenancyId)), today);
}

export async function invoicePayments(db: Db, orgId: string, invoiceId: string) {
  return db.select().from(payments).where(and(eq(payments.orgId, orgId), eq(payments.invoiceId, invoiceId))).orderBy(asc(payments.paidOn));
}

async function oneRow(db: Db, orgId: string, invoiceId: string, today: IsoDate): Promise<LedgerRow> {
  const org = await getOrg(db, orgId);
  const [row] = await ledgerRows(db, org, and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId)), today);
  if (!row) throw notFound("Invoice");
  return row;
}

/**
 * Record a payment (UPI seen in the owner's app, cash or bank). The amount is checked against the
 * balance computed on the server; the client never sends totals. `expectedBalance` is what the person
 * saw when they tapped: when it no longer holds, the same payment may already be in, so nothing is saved.
 */
export async function recordPayment(
  db: Db,
  orgId: string,
  input: { invoiceId: string; amount: number; expectedBalance?: number; mode: "upi" | "cash" | "bank"; reference?: string; paidOn: IsoDate; recordedBy: string },
  today: IsoDate,
) {
  if (!isIsoDate(input.paidOn) || input.paidOn > today) throw badRequest("Payment date must be today or earlier");
  const after = await db.transaction(async (tx) => {
    const [invoice] = await tx.select({ tenancyId: invoices.tenancyId }).from(invoices).where(and(eq(invoices.orgId, orgId), eq(invoices.id, input.invoiceId)));
    if (!invoice) throw notFound("Invoice");
    await lockTenancy(tx, orgId, invoice.tenancyId);
    const row = await oneRow(tx, orgId, input.invoiceId, today);
    if (input.expectedBalance !== undefined && input.expectedBalance !== row.view.balance) {
      throw new StoreError(409, "The balance changed since you opened this. Reload the page and check the ledger.");
    }
    const err = checkPayment(input.amount, row.view.balance);
    if (err) throw badRequest(err);
    await tx.insert(payments).values({
      id: newId(),
      orgId,
      invoiceId: input.invoiceId,
      amount: input.amount,
      mode: input.mode,
      reference: input.reference?.trim() || null,
      paidOn: input.paidOn,
      recordedBy: input.recordedBy,
    });
    return oneRow(tx, orgId, input.invoiceId, today);
  });
  const [resident] = await db.select().from(residents).where(eq(residents.id, after.resident.id));
  await notifyResident(db, resident, {
    kind: "service",
    template: "receipt",
    body: `Receipt: ${formatINR(input.amount)} received for rent ${formatMonth(after.invoice.month)} (${input.mode.toUpperCase()}). ${
      after.view.balance > 0 ? `Balance due: ${formatINR(after.view.balance)}.` : "Fully paid. Thank you!"
    }`,
  });
  return after;
}

export async function setLateFeeWaived(db: Db, orgId: string, invoiceId: string, waived: boolean) {
  const [inv] = await db.update(invoices).set({ lateFeeWaived: waived }).where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId))).returning();
  if (!inv) throw notFound("Invoice");
  return inv;
}

function reminderBody(row: LedgerRow, stage: Parameters<typeof reminderText>[0]["stage"]) {
  return reminderText({
    residentName: row.resident.name,
    month: formatMonth(row.invoice.month),
    balance: row.view.balance,
    dueDate: formatDate(row.invoice.dueDate),
    stage,
    payLink: portalUrl(row.resident),
    formatAmount: formatINR,
  });
}

/**
 * Daily reminder job: for each unpaid invoice, prepare the reminder for the stage reached
 * (3 days before, due day, +3, +7). Each (invoice, stage) is prepared at most once.
 */
export async function runReminders(db: Db, orgId: string, today: IsoDate) {
  const open = await openBalances(db, orgId, today);
  const result = { prepared: 0, skipped: 0, alreadyPrepared: 0 };
  for (const row of open) {
    const stage = reminderStage(row.invoice.dueDate, today);
    if (stage === null) continue;
    const [resident] = await db.select().from(residents).where(eq(residents.id, row.resident.id));
    const res = await notifyResident(db, resident, {
      kind: "service",
      template: `rent_reminder_${stage}`,
      body: reminderBody(row, stage),
      dedupeKey: `rem:${row.invoice.id}:${stage}`,
    });
    if (res.status === "prepared") result.prepared++;
    else if (res.status === "skipped") result.skipped++;
    else result.alreadyPrepared++;
  }
  return result;
}

/** Owner taps "Remind" on one invoice. */
export async function sendReminder(db: Db, orgId: string, invoiceId: string, today: IsoDate) {
  const row = await oneRow(db, orgId, invoiceId, today);
  if (row.view.balance <= 0) throw badRequest("This invoice is already paid");
  const stage = reminderStage(row.invoice.dueDate, today) ?? -3;
  const [resident] = await db.select().from(residents).where(eq(residents.id, row.resident.id));
  return notifyResident(db, resident, { kind: "service", template: "rent_reminder_manual", body: reminderBody(row, stage) });
}

/** Resident-facing invoices for a tenancy, with UPI links. */
export async function residentInvoices(db: Db, orgId: string, residentId: string, today: IsoDate) {
  const org = await getOrg(db, orgId);
  return ledgerRows(db, org, and(eq(invoices.orgId, orgId), eq(residents.id, residentId)), today);
}
