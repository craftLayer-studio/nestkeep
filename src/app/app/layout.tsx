import type { ReactNode } from "react";
import { AppFrame } from "@/components/AppFrame";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { getOrg } from "@/server/store/org";

export const dynamic = "force-dynamic";

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const staff = await pageStaff();
  const org = await getOrg(await getDb(), staff.orgId);
  return (
    <AppFrame staffName={staff.name} role={staff.role} orgName={org.name} isDemo={org.isDemo}>
      {children}
    </AppFrame>
  );
}
