"use client";

import { useMemo, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Link } from "@astryxdesign/core/Link";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { formatPhone, type PoliceStatus } from "@/domain";
import { PageHeader, PoliceBadge } from "./ui";

type Row = {
  id: string;
  name: string;
  phone: string;
  status: "applicant" | "active" | "exited";
  occupation: string | null;
  propertyName: string;
  policeStatus: PoliceStatus;
  consentService: boolean;
  consentMarketing: boolean;
} & Record<string, unknown>;

const STATUS = { applicant: { label: "Applicant", v: "info" }, active: { label: "Current", v: "success" }, exited: { label: "Moved out", v: "neutral" } } as const;

export function ResidentsView({ rows }: { rows: Row[] }) {
  const [tab, setTab] = useState<"active" | "applicant" | "exited">("active");
  const [q, setQ] = useState("");
  const shown = useMemo(
    () => rows.filter((r) => r.status === tab && (!q || r.name.toLowerCase().includes(q.toLowerCase()) || r.phone.includes(q.replace(/\D/g, "")))),
    [rows, tab, q],
  );
  const cols: TableColumn<Row>[] = [
    {
      key: "name",
      header: "Resident",
      width: proportional(2),
      renderCell: (r) => (
        <VStack gap={0.5}>
          <Link href={`/app/residents/${r.id}`}>{r.name}</Link>
          <Text type="supporting" color="secondary">
            {formatPhone(r.phone)}
            {r.occupation ? ` · ${r.occupation}` : ""}
          </Text>
        </VStack>
      ),
    },
    { key: "propertyName", header: "Property", width: proportional(2) },
    { key: "status", header: "Status", width: proportional(1), renderCell: (r) => <Badge label={STATUS[r.status].label} variant={STATUS[r.status].v} /> },
    { key: "police", header: "Police verification", width: proportional(1), renderCell: (r) => <PoliceBadge status={r.policeStatus} /> },
    {
      key: "consent",
      header: "WhatsApp consent",
      width: proportional(1),
      renderCell: (r) => (
        <HStack gap={1} wrap="wrap">
          <Badge label={r.consentService ? "Updates: yes" : "Updates: no"} variant={r.consentService ? "green" : "neutral"} />
          <Badge label={r.consentMarketing ? "Offers: yes" : "Offers: no"} variant={r.consentMarketing ? "green" : "neutral"} />
        </HStack>
      ),
    },
  ];
  const count = (s: Row["status"]) => rows.filter((r) => r.status === s).length;
  return (
    <VStack gap={5}>
      <PageHeader title="Residents and KYC" description="Everyone who has filled the move-in form, with KYC, police verification and consent." />
      <HStack gap={4} wrap="wrap" vAlign="end">
        <SegmentedControl label="Resident status" value={tab} onChange={(v) => setTab(v as typeof tab)}>
          <SegmentedControlItem value="active" label={`Current (${count("active")})`} />
          <SegmentedControlItem value="applicant" label={`Applicants (${count("applicant")})`} />
          <SegmentedControlItem value="exited" label={`Moved out (${count("exited")})`} />
        </SegmentedControl>
        <TextInput label="Search" isLabelHidden placeholder="Search name or phone" value={q} onChange={setQ} type="search" />
      </HStack>
      <Table<Row> data={shown} columns={cols} idKey="id" />
    </VStack>
  );
}
