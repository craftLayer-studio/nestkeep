import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JoinForm } from "@/components/JoinForm";
import { getDb } from "@/server/db/client";
import { resolveQr } from "@/server/store/inventory";
import { getOrg } from "@/server/store/org";

export const metadata: Metadata = { title: "Move-in form", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const hit = await resolveQr(db, token);
  if (!hit || hit.qr.kind !== "join") notFound();
  const org = await getOrg(db, hit.qr.orgId);
  return <JoinForm token={token} org={{ name: org.name, isDemo: org.isDemo, noticeDays: org.noticeDays, dueDay: org.dueDay }} propertyName={hit.property.name} />;
}
