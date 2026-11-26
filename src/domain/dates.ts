/**
 * Calendar helpers. Calendar dates are ISO strings ("2026-11-25") in India Standard Time.
 * Instants are epoch milliseconds (stored as UTC timestamptz).
 */
export const IST_OFFSET_MINUTES = 330;
const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export type IsoDate = string;
export type MonthKey = string;

export function isIsoDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isMonthKey(value: string): boolean {
  return MONTH_RE.test(value);
}

/** Calendar date in IST for an instant. */
export function istDate(now: number): IsoDate {
  return new Date(now + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/** Instant of IST midnight at the start of a calendar date. */
export function istMidnight(date: IsoDate): number {
  return Date.parse(`${date}T00:00:00Z`) - IST_OFFSET_MINUTES * 60_000;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

export function monthOf(date: IsoDate): MonthKey {
  return date.slice(0, 7);
}

export function addMonths(month: MonthKey, n: number): MonthKey {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function daysInMonth(month: MonthKey): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Due date for a month, clamping the due day to the month's length (31 -> 30 Nov). */
export function dueDateFor(month: MonthKey, dueDay: number): IsoDate {
  const day = Math.min(Math.max(1, Math.floor(dueDay)), daysInMonth(month));
  return `${month}-${String(day).padStart(2, "0")}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11" -> "Nov 2026" */
export function formatMonth(month: MonthKey): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "2026-11-05" -> "5 Nov 2026" */
export function formatDate(date: IsoDate): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Instant -> "25 Nov, 14:05" in IST. */
export function formatDateTime(at: number): string {
  const d = new Date(at + IST_OFFSET_MINUTES * 60_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${hh}:${mm}`;
}
