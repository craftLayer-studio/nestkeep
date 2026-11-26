import type { Metadata } from "next";
import { QrSheetView } from "@/components/QrSheetView";
import { getDb } from "@/server/db/client";
import { qrDataUri, qrTargetUrl } from "@/server/qr";
import { pageStaff } from "@/server/session";
import { listQrCodes } from "@/server/store/inventory";
import { listProperties } from "@/server/store/inventory";

export const metadata: Metadata = { title: "QR sheet" };

export default async function QrPage() {
  const staff = await pageStaff(["owner"]);
  const db = await getDb();
  const rows = await listQrCodes(db, staff.orgId);
  const codes = await Promise.all(
    rows.map(async ({ qr, propertyName }) => {
      const url = qrTargetUrl(qr.kind, qr.token);
      return { id: qr.id, kind: qr.kind, label: qr.label, propertyName, url, image: await qrDataUri(url) };
    }),
  );
  const props = (await listProperties(db, staff.orgId)).map((p) => ({ id: p.id, name: p.name }));
  return <QrSheetView codes={codes} properties={props} />;
}
