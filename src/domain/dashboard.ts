import type { Paise } from "./money";
import type { InvoiceView } from "./rent";

export interface CollectionSummary {
  billed: Paise;
  collected: Paise;
  outstanding: Paise;
  collectedPct: number;
  defaulters: number;
}

/** Rent collected vs due for a set of invoice views (usually one month). */
export function summarizeCollection(views: InvoiceView[]): CollectionSummary {
  let billed = 0;
  let collected = 0;
  let outstanding = 0;
  let defaulters = 0;
  for (const v of views) {
    billed += v.total;
    collected += Math.min(v.paid, v.total);
    outstanding += v.balance;
    if (v.status === "overdue") defaulters += 1;
  }
  return { billed, collected, outstanding, collectedPct: billed === 0 ? 0 : Math.round((collected / billed) * 100), defaulters };
}
