import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResidentDetailView } from "@/components/ResidentDetailView";
import { istDate } from "@/domain";
import { getDb } from "@/server/db/client";
import { StoreError } from "@/server/errors";
import { pageStaff } from "@/server/session";
import { getProperty } from "@/server/store/inventory";
import { getOrg } from "@/server/store/org";
import { residentInvoices } from "@/server/store/rent";
import { getResident, listConsents, listDocuments } from "@/server/store/residents";
import { currentTenancy, tenancyBed } from "@/server/store/tenancy";
import { portalUrl } from "@/server/store/notify";

export const metadata: Metadata = { title: "Resident" };

export default async function ResidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await pageStaff();
  const db = await getDb();
  const today = istDate(serverNow());
  const r = await getResident(db, staff.orgId, id).catch((e) => {
    if (e instanceof StoreError) notFound();
    throw e;
  });
  const org = await getOrg(db, staff.orgId);
  const property = await getProperty(db, staff.orgId, r.propertyId);
  const tenancy = await currentTenancy(db, staff.orgId, r.id);
  const bed = tenancy ? await tenancyBed(db, staff.orgId, tenancy.bedId) : null;
  const ledger = await residentInvoices(db, staff.orgId, r.id, today);
  const docs = await listDocuments(db, staff.orgId, r.id);
  const consents = await listConsents(db, staff.orgId, r.id);
  return (
    <ResidentDetailView
      resident={{ ...r, portalToken: "" }}
      portalLink={staff.role === "owner" ? portalUrl(r) : null}
      propertyName={property.name}
      tenancy={tenancy}
      bed={bed ? { room: bed.room.number, label: bed.bed.label } : null}
      ledger={ledger}
      docs={docs.map((d) => ({ id: d.id, docType: d.docType, maskedNumber: d.maskedNumber, hasFile: Boolean(d.fileRef), mime: d.mime, retentionUntil: d.retentionUntil, createdAt: d.createdAt }))}
      consents={consents}
      isOwner={staff.role === "owner"}
      isDemo={org.isDemo}
    />
  );
}
