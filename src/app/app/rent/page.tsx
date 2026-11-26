import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { RentView } from "@/components/RentView";
import { istDate, isMonthKey, monthOf, summarizeCollection } from "@/domain";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { ensureInvoices, monthLedger } from "@/server/store/rent";

export const metadata: Metadata = { title: "Rent ledger" };

export default async function RentPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const staff = await pageStaff(["owner"]);
  const db = await getDb();
  const today = istDate(serverNow());
  const sp = await searchParams;
  const month = sp.month && isMonthKey(sp.month) ? sp.month : monthOf(today);
  if (month === monthOf(today)) await ensureInvoices(db, staff.orgId, month);
  const rows = await monthLedger(db, staff.orgId, month, today);
  return <RentView rows={rows} month={month} today={today} summary={summarizeCollection(rows.map((r) => r.view))} />;
}
