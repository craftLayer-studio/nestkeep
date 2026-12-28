import type { ReactNode } from "react";
import { AppFrame } from "@/components/AppFrame";
import { istDate } from "@/domain";
import { serverNow } from "@/server/clock";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { getOrg } from "@/server/store/org";
import { deleteExpiredKycFiles } from "@/server/store/residents";

export const dynamic = "force-dynamic";

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const staff = await pageStaff();
  const db = await getDb();
  const org = await getOrg(db, staff.orgId);
  // There is no scheduler, so opening the app is what keeps the promise to delete ID files on time.
  await deleteExpiredKycFiles(db, staff.orgId, istDate(serverNow()));
  return (
    <AppFrame staffName={staff.name} role={staff.role} orgName={org.name} isDemo={org.isDemo}>
      {children}
    </AppFrame>
  );
}
