import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { MealsView } from "@/components/MealsView";
import { addDays, istDate } from "@/domain";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { listProperties } from "@/server/store/inventory";
import { kitchenCounts } from "@/server/store/meals";

export const metadata: Metadata = { title: "Meals and kitchen" };

export default async function MealsPage() {
  const staff = await pageStaff();
  const db = await getDb();
  const today = istDate(serverNow());
  const days = [today, addDays(today, 1), addDays(today, 2)];
  const props = (await listProperties(db, staff.orgId)).filter((p) => p.foodIncluded);
  const data = await Promise.all(
    props.map(async (p) => ({ id: p.id, name: p.name, days: await Promise.all(days.map(async (d) => ({ date: d, counts: await kitchenCounts(db, staff.orgId, p.id, d) }))) })),
  );
  return <MealsView properties={data} />;
}
