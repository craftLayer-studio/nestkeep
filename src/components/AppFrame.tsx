"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { VStack } from "@astryxdesign/core/VStack";
import { Text } from "@astryxdesign/core/Text";
import { postJson } from "@/lib/client";

type Role = "owner" | "warden";

const NAV: Array<{ section: string; items: Array<{ href: string; label: string; roles: Role[] }> }> = [
  {
    section: "Run the PG",
    items: [
      { href: "/app", label: "Dashboard", roles: ["owner"] },
      { href: "/app/beds", label: "Bed board", roles: ["owner", "warden"] },
      { href: "/app/residents", label: "Residents and KYC", roles: ["owner", "warden"] },
      { href: "/app/rent", label: "Rent ledger", roles: ["owner"] },
      { href: "/app/tickets", label: "Complaints", roles: ["owner", "warden"] },
      { href: "/app/meals", label: "Meals and kitchen", roles: ["owner", "warden"] },
      { href: "/app/visitors", label: "Visitor log", roles: ["owner", "warden"] },
    ],
  },
  {
    section: "Owner",
    items: [
      { href: "/app/messages", label: "WhatsApp outbox", roles: ["owner"] },
      { href: "/app/qr", label: "QR sheet", roles: ["owner"] },
      { href: "/app/settings", label: "Settings", roles: ["owner"] },
    ],
  },
];

export function AppFrame({ children, staffName, role, orgName, isDemo }: { children: ReactNode; staffName: string; role: Role; orgName: string; isDemo: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const isSelected = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));
  return (
    <AppShell
      contentPadding={6}
      sideNav={
        <SideNav
          header={<SideNavHeading heading="NestKeep" headingHref="/" subheading={orgName} headerEndContent={isDemo ? <Badge label="Demo" variant="warning" /> : undefined} />}
          footer={
            <VStack gap={2} padding={2}>
              <Text type="supporting" color="secondary">
                {staffName} · {role === "owner" ? "Owner" : "Warden"}
              </Text>
              <Button
                label="Sign out"
                variant="ghost"
                size="sm"
                clickAction={async () => {
                  await postJson("/api/auth/logout");
                  router.push("/login");
                }}
              />
            </VStack>
          }
        >
          {NAV.map((s) => {
            const items = s.items.filter((i) => i.roles.includes(role));
            if (!items.length) return null;
            return (
              <SideNavSection key={s.section} title={s.section}>
                {items.map((i) => (
                  <SideNavItem key={i.href} label={i.label} href={i.href} isSelected={isSelected(i.href)} />
                ))}
              </SideNavSection>
            );
          })}
        </SideNav>
      }
    >
      {children}
    </AppShell>
  );
}
