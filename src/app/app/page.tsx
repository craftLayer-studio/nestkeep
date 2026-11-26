import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { DashboardView } from "@/components/DashboardView";
import { istDate } from "@/domain";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { ownerDashboard } from "@/server/store/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const staff = await pageStaff(["owner"]);
  const now = serverNow();
  const data = await ownerDashboard(await getDb(), staff.orgId, istDate(now), now);
  return <DashboardView data={data} />;
}
