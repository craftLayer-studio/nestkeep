import type { Metadata } from "next";
import { MessagesView } from "@/components/MessagesView";
import { getDb } from "@/server/db/client";
import { pageStaff } from "@/server/session";
import { listOutbox } from "@/server/store/outbox";

export const metadata: Metadata = { title: "WhatsApp outbox" };

export default async function MessagesPage() {
  const staff = await pageStaff(["owner"]);
  const rows = await listOutbox(await getDb(), staff.orgId, 200);
  return <MessagesView rows={rows} />;
}
