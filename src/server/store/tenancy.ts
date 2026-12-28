import { and, desc, eq, ne } from "drizzle-orm";
import {
  addDays,
  checkDepositReceived,
  depositDue,
  expectedExitDate,
  formatDate,
  formatINR,
  isIsoDate,
  KYC_RETENTION_DAYS,
  settleDeposit,
  type Deduction,
  type IsoDate,
  type Paise,
} from "@/domain";
import type { Db } from "../db/client";
import { beds, payments, residentDocuments, residents, rooms, tenancies } from "../db/schema";
import { badRequest, notFound, StoreError } from "../errors";
import { newId } from "../ids";
import { lockTenancy } from "./locks";
import { getOrg } from "./org";
import { notifyResident } from "./notify";
import { ensureInvoices, tenancyLedger } from "./rent";
import { getResident } from "./residents";

export type Tenancy = typeof tenancies.$inferSelect;

export async function currentTenancy(db: Db, orgId: string, residentId: string): Promise<Tenancy | null> {
  const [t] = await db
    .select()
    .from(tenancies)
    .where(and(eq(tenancies.orgId, orgId), eq(tenancies.residentId, residentId)))
    .orderBy(desc(tenancies.createdAt))
    .limit(1);
  return t ?? null;
}

export async function tenancyBed(db: Db, orgId: string, bedId: string) {
  const [row] = await db
    .select({ bed: beds, room: rooms })
    .from(beds)
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .where(and(eq(beds.orgId, orgId), eq(beds.id, bedId)));
  if (!row) throw notFound("Bed");
  return row;
}

const depositLine = (agreed: Paise, received: Paise) =>
  `Deposit ${formatINR(agreed)} agreed, ${formatINR(received)} received${depositDue(agreed, received) ? `, ${formatINR(depositDue(agreed, received))} due` : ""}.`;

/**
 * Assign an applicant to a vacant bed. Rent and deposit default to the bed's price. The deposit received
 * is only what staff say came in, and zero when they say nothing.
 */
export async function moveIn(
  db: Db,
  orgId: string,
  input: { residentId: string; bedId: string; startDate: IsoDate; rent?: number; deposit?: number; depositPaid?: number },
  today: IsoDate,
) {
  const org = await getOrg(db, orgId);
  if (!isIsoDate(input.startDate)) throw badRequest("Start date is invalid");
  if (input.startDate < addDays(today, -31)) throw badRequest("Start date is too far in the past");

  const { t, resident, room, bed } = await db.transaction(async (tx) => {
    // Hold the bed and the person, then check: two taps must not fill a bed twice or give one person two beds.
    await tx.select({ id: beds.id }).from(beds).where(and(eq(beds.orgId, orgId), eq(beds.id, input.bedId))).for("update");
    await tx.select({ id: residents.id }).from(residents).where(and(eq(residents.orgId, orgId), eq(residents.id, input.residentId))).for("update");
    const resident = await getResident(tx, orgId, input.residentId);
    if (resident.status === "active") throw badRequest("This resident already has a bed");
    const { bed, room } = await tenancyBed(tx, orgId, input.bedId);
    if (bed.blocked) throw badRequest("This bed is blocked");
    if (room.propertyId !== resident.propertyId) throw badRequest("Pick a bed in the property the resident applied to");
    const rent = input.rent ?? bed.rent;
    const deposit = input.deposit ?? bed.deposit;
    const depositPaid = input.depositPaid ?? 0;
    if (!Number.isInteger(rent) || rent <= 0) throw badRequest("Rent must be more than zero");
    if (!Number.isInteger(deposit) || deposit < 0) throw badRequest("Deposit cannot be negative");
    const depositError = checkDepositReceived(depositPaid, deposit);
    if (depositError) throw badRequest(depositError);
    const live = await tx.select({ id: tenancies.id }).from(tenancies).where(and(eq(tenancies.bedId, bed.id), ne(tenancies.status, "ended")));
    if (live.length) throw new StoreError(409, "This bed is already taken or reserved");
    const [t] = await tx
      .insert(tenancies)
      .values({
        id: newId(),
        orgId,
        bedId: bed.id,
        residentId: resident.id,
        startDate: input.startDate,
        rent,
        deposit,
        depositPaid,
        noticeDays: org.noticeDays,
        status: "active",
      })
      .returning();
    await tx.update(residents).set({ status: "active" }).where(eq(residents.id, resident.id));
    return { t, resident, room, bed };
  });
  if (input.startDate.slice(0, 7) <= today.slice(0, 7)) await ensureInvoices(db, orgId, today.slice(0, 7));
  await notifyResident(db, { ...resident, status: "active" }, {
    kind: "service",
    template: "move_in",
    body: `Your bed ${room.number}-${bed.label} is confirmed from ${formatDate(input.startDate)}. Rent ${formatINR(t.rent)} per month, due on day ${org.dueDay}. ${depositLine(t.deposit, t.depositPaid)}`,
  });
  return t;
}

async function getTenancy(db: Db, orgId: string, tenancyId: string): Promise<Tenancy> {
  const [t] = await db.select().from(tenancies).where(and(eq(tenancies.orgId, orgId), eq(tenancies.id, tenancyId)));
  if (!t) throw notFound("Tenancy");
  return t;
}

/**
 * Correct or add to the deposit received so far. The schema keeps one running total, not each receipt, so the
 * prepared message is the only dated trace. `expected` is the total the owner saw: a second tap finds it changed.
 */
export async function setDepositReceived(db: Db, orgId: string, tenancyId: string, input: { received: Paise; expected: Paise }) {
  const updated = await db.transaction(async (tx) => {
    const t = await lockTenancy(tx, orgId, tenancyId);
    if (t.status === "ended") throw badRequest("This stay has ended and its deposit is settled");
    if (t.depositPaid !== input.expected) throw new StoreError(409, "The deposit record changed since you opened this. Reload the page and check it.");
    const err = checkDepositReceived(input.received, t.deposit);
    if (err) throw badRequest(err);
    const [u] = await tx.update(tenancies).set({ depositPaid: input.received }).where(eq(tenancies.id, t.id)).returning();
    return u;
  });
  const resident = await getResident(db, orgId, updated.residentId);
  await notifyResident(db, resident, {
    kind: "service",
    template: "deposit_update",
    body: `Deposit record updated. ${depositLine(updated.deposit, updated.depositPaid)}`,
  });
  return updated;
}

/** Resident (or owner) gives notice. Expected exit = notice date + notice period. */
export async function giveNotice(db: Db, orgId: string, tenancyId: string, today: IsoDate) {
  const { expectedExit, updated } = await db.transaction(async (tx) => {
    const t = await lockTenancy(tx, orgId, tenancyId);
    if (t.status !== "active") throw badRequest(t.status === "notice" ? "Notice already given" : "This stay has ended");
    const expectedExit = expectedExitDate(today, t.noticeDays);
    const [updated] = await tx.update(tenancies).set({ status: "notice", noticeGivenOn: today, expectedExit }).where(eq(tenancies.id, t.id)).returning();
    return { expectedExit, updated };
  });
  const resident = await getResident(db, orgId, updated.residentId);
  await notifyResident(db, resident, {
    kind: "service",
    template: "notice_ack",
    body: `Notice received on ${formatDate(today)}. Your expected move-out date is ${formatDate(expectedExit)}. Deposit settlement is shared at exit.`,
  });
  return updated;
}

export async function withdrawNotice(db: Db, orgId: string, tenancyId: string) {
  return db.transaction(async (tx) => {
    const t = await lockTenancy(tx, orgId, tenancyId);
    if (t.status !== "notice") throw badRequest("No notice to withdraw");
    const [updated] = await tx.update(tenancies).set({ status: "active", noticeGivenOn: null, expectedExit: null }).where(eq(tenancies.id, t.id)).returning();
    return updated;
  });
}

export async function settlementPreview(db: Db, orgId: string, tenancyId: string, deductions: Deduction[], today: IsoDate) {
  const t = await getTenancy(db, orgId, tenancyId);
  const ledger = await tenancyLedger(db, orgId, t.id, today);
  const unpaid = ledger.reduce((s, r) => s + r.view.balance, 0);
  return settleDeposit(t.depositPaid, unpaid, deductions);
}

/** Exit: settle the deposit against unpaid dues and deductions, free the bed, shorten KYC retention. */
export async function settleAndExit(db: Db, orgId: string, tenancyId: string, input: { deductions: Deduction[]; note?: string }, today: IsoDate, now = Date.now()) {
  for (const d of input.deductions) if (!Number.isInteger(d.amount) || d.amount < 0) throw badRequest("Deductions must be positive amounts");
  const { updated, s } = await db.transaction(async (tx) => {
    const t = await lockTenancy(tx, orgId, tenancyId);
    if (t.status === "ended") throw badRequest("Already settled");
    const ledger = await tenancyLedger(tx, orgId, t.id, today);
    const s = await settlementPreview(tx, orgId, tenancyId, input.deductions, today);
    const [u] = await tx
      .update(tenancies)
      .set({
        status: "ended",
        exitDate: today,
        expectedExit: t.expectedExit ?? today,
        depositDeductions: s.deductions,
        depositDeductionNote: input.note?.trim() || input.deductions.map((d) => d.label).join(", ") || null,
        depositRefund: s.refund,
        settledAt: new Date(now),
      })
      .where(eq(tenancies.id, t.id))
      .returning();
    // Use the deposit to clear unpaid invoices, oldest first.
    let pool = s.deposit;
    for (const row of [...ledger].reverse()) {
      if (pool <= 0) break;
      const take = Math.min(pool, row.view.balance);
      if (take <= 0) continue;
      pool -= take;
      await tx.insert(payments).values({ id: newId(), orgId, invoiceId: row.invoice.id, amount: take, mode: "deposit", reference: "Adjusted from deposit", paidOn: today, recordedBy: "settlement" });
    }
    await tx.update(residents).set({ status: "exited" }).where(eq(residents.id, t.residentId));
    // DPDP storage limitation: keep KYC 180 days after exit (police/legal), then deleteExpiredKycFiles removes it.
    await tx.update(residentDocuments).set({ retentionUntil: addDays(today, KYC_RETENTION_DAYS) }).where(eq(residentDocuments.residentId, t.residentId));
    return { updated: u, s };
  });
  const resident = await getResident(db, orgId, updated.residentId);
  await notifyResident(db, resident, {
    kind: "service",
    template: "deposit_settlement",
    body: `Deposit settlement: deposit ${formatINR(s.deposit)}, unpaid dues ${formatINR(s.unpaidDues)}, deductions ${formatINR(s.deductions)}. Refund ${formatINR(s.refund)}${s.stillOwed ? `; still owed ${formatINR(s.stillOwed)}` : ""}.`,
  });
  return { tenancy: updated, settlement: s };
}
