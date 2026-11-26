import type { Metadata } from "next";
import { ResidentsView } from "@/components/ResidentsView";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { listResidents } from "@/server/store/residents";

export const metadata: Metadata = { title: "Residents" };

export default async function ResidentsPage() {
  const staff = await pageStaff();
  const rows = await listResidents(await getDb(), staff.orgId);
  return (
    <ResidentsView
      rows={rows.map(({ r, propertyName }) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        status: r.status,
        occupation: r.occupation,
        propertyName,
        policeStatus: r.policeStatus,
        consentService: r.consentService,
        consentMarketing: r.consentMarketing,
      }))}
    />
  );
}
