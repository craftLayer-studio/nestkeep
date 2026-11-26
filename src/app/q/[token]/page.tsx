import { serverNow } from "@/server/clock";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QrPageView } from "@/components/QrPageView";
import { istDate } from "@/domain";
import { getDb } from "@/server/db/client";
import { resolveQr } from "@/server/store/inventory";
import { menusFor } from "@/server/store/meals";
import { getOrg } from "@/server/store/org";

export const metadata: Metadata = { title: "Help desk", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function QrPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const hit = await resolveQr(db, token);
  if (!hit || hit.qr.kind === "join") notFound();
  const org = await getOrg(db, hit.qr.orgId);
  const today = istDate(serverNow());
  const menu = hit.property.foodIncluded ? await menusFor(db, org.id, hit.property.id, [today]) : [];
  return (
    <QrPageView
      token={token}
      org={{ name: org.name, isDemo: org.isDemo }}
      place={{ label: hit.qr.label, kind: hit.qr.kind, propertyName: hit.property.name, room: hit.room?.number ?? null }}
      menu={menu.map((m) => ({ meal: m.meal, items: m.items }))}
    />
  );
}
