import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResidentPortalView } from "@/components/ResidentPortalView";
import { getDb } from "@/server/db/client";
import { residentPortal } from "@/server/store/portal";

export const metadata: Metadata = { title: "My stay", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ResidentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const now = serverNow();
  const data = await residentPortal(await getDb(), token, now);
  if (!data) notFound();
  const { resident, ...rest } = data;
  return (
    <ResidentPortalView
      token={token}
      now={now}
      {...rest}
      resident={{ name: resident.name, status: resident.status, consentService: resident.consentService, consentMarketing: resident.consentMarketing, policeStatus: resident.policeStatus }}
    />
  );
}
