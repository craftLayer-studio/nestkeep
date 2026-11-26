import { addDays, istMidnight, type IsoDate } from "./dates";

export const MEALS = ["breakfast", "lunch", "dinner"] as const;
export type Meal = (typeof MEALS)[number];

export const MEAL_LABELS: Record<Meal, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };

/**
 * Opt-out cut-off per meal, as minutes from IST midnight of the meal's day.
 * Breakfast closes at 10 pm the night before; lunch at 9 am; dinner at 4 pm.
 */
export const CUTOFF_MINUTES: Record<Meal, number> = {
  breakfast: -120,
  lunch: 9 * 60,
  dinner: 16 * 60,
};

export function cutoffAt(date: IsoDate, meal: Meal): number {
  return istMidnight(date) + CUTOFF_MINUTES[meal] * 60_000;
}

export function canChangeOptOut(date: IsoDate, meal: Meal, now: number): boolean {
  return now < cutoffAt(date, meal);
}

export function cutoffLabel(meal: Meal): string {
  const m = CUTOFF_MINUTES[meal];
  const prevDay = m < 0;
  const mins = ((m % 1440) + 1440) % 1440;
  const h = Math.floor(mins / 60);
  const mm = String(mins % 60).padStart(2, "0");
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mm} ${h < 12 ? "am" : "pm"}${prevDay ? " the night before" : ""}`;
}

/** Kitchen headcount: residents eating = residents present minus opt-outs for that meal. */
export function headcount(residents: number, optOuts: number): number {
  return Math.max(0, residents - optOuts);
}

/** The next few days a resident can plan meals for. */
export function planningDays(today: IsoDate, n = 3): IsoDate[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i));
}
