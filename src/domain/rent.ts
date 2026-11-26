import { daysBetween, type IsoDate } from "./dates";
import { assertPaise, type Paise } from "./money";

/** Owner's late-fee rule. Fee accrues per day after the grace period, up to a cap. */
export interface LateFeeRule {
  perDay: Paise;
  graceDays: number;
  cap: Paise;
}

export interface InvoiceInput {
  rent: Paise;
  dueDate: IsoDate;
  lateFeeWaived: boolean;
}

export interface PaymentInput {
  amount: Paise;
  /** Calendar date (IST) the payment was received. */
  paidOn: IsoDate;
}

export type InvoiceStatus = "paid" | "partial" | "due" | "overdue";

export interface InvoiceView {
  rent: Paise;
  lateFee: Paise;
  total: Paise;
  paid: Paise;
  balance: Paise;
  daysLate: number;
  status: InvoiceStatus;
}

/** Late fee for a number of days late under a rule. */
export function lateFeeFor(daysLate: number, rule: LateFeeRule): Paise {
  const chargeable = Math.max(0, daysLate - rule.graceDays);
  return Math.min(rule.cap, chargeable * rule.perDay);
}

/**
 * Work out what a resident owes on one invoice today. Late fee stops accruing on the day the
 * rent itself is fully paid. Payments go to rent first, then to the late fee.
 */
export function invoiceView(inv: InvoiceInput, payments: PaymentInput[], today: IsoDate, rule: LateFeeRule): InvoiceView {
  assertPaise(inv.rent, "rent");
  const sorted = [...payments].sort((a, b) => (a.paidOn < b.paidOn ? -1 : a.paidOn > b.paidOn ? 1 : 0));
  let running = 0;
  let rentClearedOn: IsoDate | null = null;
  for (const p of sorted) {
    assertPaise(p.amount, "payment");
    running += p.amount;
    if (rentClearedOn === null && running >= inv.rent) rentClearedOn = p.paidOn;
  }
  const until = rentClearedOn ?? today;
  const daysLate = Math.max(0, daysBetween(inv.dueDate, until));
  const lateFee = inv.lateFeeWaived ? 0 : lateFeeFor(daysLate, rule);
  const total = inv.rent + lateFee;
  const paid = running;
  const balance = Math.max(0, total - paid);
  let status: InvoiceStatus;
  if (balance === 0) status = "paid";
  else if (paid > 0) status = "partial";
  else if (daysBetween(inv.dueDate, today) > 0) status = "overdue";
  else status = "due";
  // A partial payment past the due date is still overdue for chasing purposes.
  if (status === "partial" && daysBetween(inv.dueDate, today) > 0) status = "overdue";
  return { rent: inv.rent, lateFee, total, paid, balance, daysLate: rentClearedOn ? daysLate : Math.max(0, daysBetween(inv.dueDate, today)), status };
}

/** Days relative to the due date on which reminders go out. */
export const REMINDER_OFFSETS = [-3, 0, 3, 7] as const;
export type ReminderOffset = (typeof REMINDER_OFFSETS)[number];

/**
 * The reminder stage that applies today, or null. Returns the latest stage reached so a missed
 * daily run still sends one (not every) reminder. Callers dedupe by (invoice, stage).
 */
export function reminderStage(dueDate: IsoDate, today: IsoDate): ReminderOffset | null {
  const rel = daysBetween(dueDate, today);
  let stage: ReminderOffset | null = null;
  for (const off of REMINDER_OFFSETS) if (rel >= off) stage = off;
  return stage;
}

export function reminderText(params: {
  residentName: string;
  month: string;
  balance: Paise;
  dueDate: string;
  stage: ReminderOffset;
  payLink: string;
  formatAmount: (p: Paise) => string;
}): string {
  const first = params.residentName.split(" ")[0];
  const amt = params.formatAmount(params.balance);
  const when =
    params.stage < 0
      ? `is due on ${params.dueDate}`
      : params.stage === 0
        ? "is due today"
        : `was due on ${params.dueDate} and is now ${params.stage} days late. Late fee applies as per your agreement`;
  return `Hi ${first}, your rent of ${amt} for ${params.month} ${when}. Pay by UPI: ${params.payLink}`;
}

/** Validate a payment amount against the open balance (no overpayment). */
export function checkPayment(amount: Paise, balance: Paise): string | null {
  if (!Number.isInteger(amount) || amount <= 0) return "Amount must be more than zero";
  if (amount > balance) return "Amount is more than the balance due";
  return null;
}

