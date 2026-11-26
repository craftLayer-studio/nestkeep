import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { SettingsView } from "@/components/SettingsView";
import { istDate } from "@/domain";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { bedBoard } from "@/server/store/inventory";
import { getOrg } from "@/server/store/org";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const staff = await pageStaff(["owner"]);
  const db = await getDb();
  const org = await getOrg(db, staff.orgId);
  const board = await bedBoard(db, staff.orgId, istDate(serverNow()));
  return <SettingsView org={org} properties={board.map((p) => ({ id: p.id, name: p.name, rooms: p.rooms.map((r) => ({ id: r.id, number: r.number, beds: r.beds.length })) }))} />;
}
