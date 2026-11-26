import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { BedBoardView } from "@/components/BedBoardView";
import { istDate } from "@/domain";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { bedBoard, boardSummary } from "@/server/store/inventory";
import { listResidents } from "@/server/store/residents";

export const metadata: Metadata = { title: "Bed board" };

export default async function BedsPage() {
  const staff = await pageStaff();
  const db = await getDb();
  const today = istDate(serverNow());
  const board = await bedBoard(db, staff.orgId, today);
  const applicants = (await listResidents(db, staff.orgId))
    .filter((x) => x.r.status === "applicant")
    .map((x) => ({ id: x.r.id, name: x.r.name, propertyId: x.r.propertyId, phone: x.r.phone }));
  return <BedBoardView board={board} summary={boardSummary(board)} applicants={applicants} today={today} canEdit={staff.role === "owner"} />;
}
