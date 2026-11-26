import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { VisitorsView } from "@/components/VisitorsView";
import { addDays, istDate } from "@/domain";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { listVisitors } from "@/server/store/visitors";

export const metadata: Metadata = { title: "Visitor log" };

export default async function VisitorsPage() {
  const staff = await pageStaff();
  const rows = await listVisitors(await getDb(), staff.orgId, addDays(istDate(serverNow()), -6));
  return <VisitorsView rows={rows} />;
}
