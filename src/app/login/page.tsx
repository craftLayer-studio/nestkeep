import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";
import { isDemoMode } from "@/server/config";
import { DEMO } from "@/server/db/seed";
import { formatPhone } from "@/domain";

export const metadata: Metadata = { title: "Staff sign in" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  const demo = isDemoMode() ? [
    { label: `Owner: ${DEMO.owner.name}`, phone: formatPhone(DEMO.owner.phone) },
    { label: `Warden: ${DEMO.warden.name}`, phone: formatPhone(DEMO.warden.phone) },
  ] : [];
  return <LoginForm demoAccounts={demo} />;
}
