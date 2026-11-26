import { addDays, daysBetween, type IsoDate } from "./dates";
import type { Paise } from "./money";

/** Expected move-out when notice is given today. */
export function expectedExitDate(noticeGivenOn: IsoDate, noticeDays: number): IsoDate {
  return addDays(noticeGivenOn, Math.max(0, Math.floor(noticeDays)));
}

export function daysUntil(today: IsoDate, date: IsoDate): number {
  return daysBetween(today, date);
}

export interface Deduction {
  label: string;
  amount: Paise;
}

export interface SettlementView {
  deposit: Paise;
  unpaidDues: Paise;
  deductions: Paise;
  refund: Paise;
  /** Amount the resident still owes after the deposit is used up. */
  stillOwed: Paise;
}

/** Deposit settlement at exit: deposit minus unpaid dues and damage/cleaning deductions. */
export function settleDeposit(deposit: Paise, unpaidDues: Paise, deductions: Deduction[]): SettlementView {
  const ded = deductions.reduce((s, d) => s + d.amount, 0);
  const net = deposit - unpaidDues - ded;
  return { deposit, unpaidDues, deductions: ded, refund: Math.max(0, net), stillOwed: Math.max(0, -net) };
}
