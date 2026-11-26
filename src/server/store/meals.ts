import { and, asc, eq, gte, inArray, isNull, lte, ne, or, count } from "drizzle-orm";
import { canChangeOptOut, cutoffLabel, headcount, isIsoDate, MEALS, MEAL_LABELS, type IsoDate, type Meal } from "@/domain";
import type { Db } from "../db/client";
import { beds, mealMenus, mealOptOuts, rooms, tenancies } from "../db/schema";
import { badRequest } from "../errors";
import { newId } from "../ids";
import { getProperty } from "./inventory";
import type { Resident } from "./residents";

export async function menusFor(db: Db, orgId: string, propertyId: string, dates: IsoDate[]) {
  if (!dates.length) return [];
  return db
    .select()
    .from(mealMenus)
    .where(and(eq(mealMenus.orgId, orgId), eq(mealMenus.propertyId, propertyId), inArray(mealMenus.date, dates)))
    .orderBy(asc(mealMenus.date));
}

export async function setMenu(db: Db, orgId: string, input: { propertyId: string; date: IsoDate; meal: Meal; items: string }) {
  await getProperty(db, orgId, input.propertyId);
  if (!isIsoDate(input.date)) throw badRequest("Date is invalid");
  if (!MEALS.includes(input.meal)) throw badRequest("Unknown meal");
  const items = input.items.trim();
  if (!items || items.length > 300) throw badRequest("Menu must be 1 to 300 characters");
  await db
    .insert(mealMenus)
    .values({ id: newId(), orgId, ...input, items })
    .onConflictDoUpdate({ target: [mealMenus.propertyId, mealMenus.date, mealMenus.meal], set: { items } });
}

export async function residentOptOuts(db: Db, residentId: string, dates: IsoDate[]) {
  if (!dates.length) return [];
  return db.select().from(mealOptOuts).where(and(eq(mealOptOuts.residentId, residentId), inArray(mealOptOuts.date, dates)));
}

/** Resident skips (or un-skips) a meal. Only before the cut-off. */
export async function setOptOut(db: Db, r: Resident, input: { date: IsoDate; meal: Meal; skip: boolean }, now = Date.now()) {
  if (r.status !== "active") throw badRequest("Only current residents can plan meals");
  if (!isIsoDate(input.date) || !MEALS.includes(input.meal)) throw badRequest("Pick a valid date and meal");
  if (!canChangeOptOut(input.date, input.meal, now)) {
    throw badRequest(`${MEAL_LABELS[input.meal]} changes close at ${cutoffLabel(input.meal)}`);
  }
  if (input.skip) {
    await db
      .insert(mealOptOuts)
      .values({ id: newId(), orgId: r.orgId, propertyId: r.propertyId, residentId: r.id, date: input.date, meal: input.meal })
      .onConflictDoNothing();
  } else {
    await db.delete(mealOptOuts).where(and(eq(mealOptOuts.residentId, r.id), eq(mealOptOuts.date, input.date), eq(mealOptOuts.meal, input.meal)));
  }
}

/** Residents staying at a property on a date (tenancy started, not past exit). */
export async function residentsPresent(db: Db, orgId: string, propertyId: string, date: IsoDate): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(tenancies)
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .where(
      and(
        eq(tenancies.orgId, orgId),
        eq(rooms.propertyId, propertyId),
        ne(tenancies.status, "ended"),
        lte(tenancies.startDate, date),
        or(isNull(tenancies.expectedExit), gte(tenancies.expectedExit, date)),
      ),
    );
  return Number(row?.n ?? 0);
}

export interface MealCount {
  meal: Meal;
  residents: number;
  optOuts: number;
  cooking: number;
  menu: string | null;
  cutoff: string;
}

/** Kitchen headcount for one day. */
export async function kitchenCounts(db: Db, orgId: string, propertyId: string, date: IsoDate): Promise<MealCount[]> {
  const present = await residentsPresent(db, orgId, propertyId, date);
  const outs = await db
    .select({ meal: mealOptOuts.meal, n: count() })
    .from(mealOptOuts)
    .where(and(eq(mealOptOuts.orgId, orgId), eq(mealOptOuts.propertyId, propertyId), eq(mealOptOuts.date, date)))
    .groupBy(mealOptOuts.meal);
  const menus = await menusFor(db, orgId, propertyId, [date]);
  return MEALS.map((meal) => {
    const o = Number(outs.find((x) => x.meal === meal)?.n ?? 0);
    return { meal, residents: present, optOuts: o, cooking: headcount(present, o), menu: menus.find((m) => m.meal === meal)?.items ?? null, cutoff: cutoffLabel(meal) };
  });
}
