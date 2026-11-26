import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { TicketsView } from "@/components/TicketsView";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { listTickets } from "@/server/store/tickets";

export const metadata: Metadata = { title: "Complaints" };

export default async function TicketsPage() {
  const staff = await pageStaff();
  const rows = await listTickets(await getDb(), staff.orgId);
  return <TicketsView rows={rows} now={serverNow()} />;
}
