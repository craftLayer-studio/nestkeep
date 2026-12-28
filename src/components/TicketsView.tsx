"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import {
  CATEGORY_LABELS,
  formatDateTime,
  formatPhone,
  isOpenTicket,
  nextTicketStatuses,
  SLA_HOURS,
  slaBreached,
  TICKET_STATUS_LABELS,
  type TicketCategory,
} from "@/domain";
import type { listTickets } from "@/server/store/tickets";
import { useAction } from "@/lib/client";
import { PageHeader, TicketBadge } from "./ui";

type Row = Awaited<ReturnType<typeof listTickets>>[number] & Record<string, unknown>;

const ACTION_LABEL = { open: "Reopen", in_progress: "Start work", resolved: "Mark resolved", closed: "Close" } as const;

function Assignee({ row }: { row: Row }) {
  const act = useAction();
  const [v, setV] = useState(row.t.assignee ?? "");
  return (
    <HStack gap={1} vAlign="end">
      <TextInput label="Assignee" isLabelHidden placeholder="Assign to" value={v} onChange={setV} width={140} />
      {v !== (row.t.assignee ?? "") ? <Button label="Save" size="sm" clickAction={async () => void (await act("/api/staff/tickets", { ticketId: row.t.id, assignee: v }, "Assigned"))} /> : null}
    </HStack>
  );
}

export function TicketsView({ rows, now }: { rows: Row[]; now: number }) {
  const act = useAction();
  const [tab, setTab] = useState<"open" | "done">("open");
  const shown = rows.filter((r) => (tab === "open" ? isOpenTicket(r.t.status) : !isOpenTicket(r.t.status)));
  const cols: TableColumn<Row>[] = [
    {
      key: "what",
      header: "Complaint",
      width: proportional(3),
      renderCell: (r) => (
        <VStack gap={0.5}>
          <HStack gap={1} vAlign="center" wrap="wrap">
            <Badge label={CATEGORY_LABELS[r.t.category as TicketCategory] ?? r.t.category} variant="blue" />
            {slaBreached(r.t.category as TicketCategory, new Date(r.t.createdAt).getTime(), r.t.status, now) ? <Badge label="Past SLA" variant="error" /> : null}
          </HStack>
          <Text>{r.t.description}</Text>
        </VStack>
      ),
    },
    {
      key: "where",
      header: "Where / who",
      width: proportional(2),
      renderCell: (r) => (
        <VStack gap={0.5}>
          <Text>
            {r.propertyName.replace(/^Demo Nest /, "")} · {r.t.qrLabel}
          </Text>
          <Text type="supporting" color="secondary">
            {r.t.reporterName}
            {r.t.reporterPhone ? ` · ${formatPhone(r.t.reporterPhone)}` : ""}
          </Text>
        </VStack>
      ),
    },
    {
      key: "when",
      header: "Raised",
      width: proportional(1),
      renderCell: (r) => (
        <VStack gap={0.5}>
          <Text>{formatDateTime(new Date(r.t.createdAt).getTime())}</Text>
          <Text type="supporting" color="secondary">
            SLA {SLA_HOURS[r.t.category as TicketCategory] ?? 48} h
          </Text>
        </VStack>
      ),
    },
    { key: "status", header: "Status", width: proportional(1), renderCell: (r) => <TicketBadge status={r.t.status} /> },
    { key: "assignee", header: "Assigned to", width: proportional(2), renderCell: (r) => (isOpenTicket(r.t.status) ? <Assignee row={r} /> : <Text>{r.t.assignee ?? "No one"}</Text>) },
    {
      key: "act",
      header: "",
      width: proportional(2),
      renderCell: (r) => (
        <HStack gap={1} wrap="wrap">
          {nextTicketStatuses(r.t.status).map((s) => (
            <Button
              key={s}
              label={ACTION_LABEL[s]}
              size="sm"
              variant={s === "resolved" ? "primary" : "secondary"}
              clickAction={async () => void (await act("/api/staff/tickets", { ticketId: r.t.id, status: s }, `Ticket ${TICKET_STATUS_LABELS[s].toLowerCase()}`))}
            />
          ))}
        </HStack>
      ),
    },
  ];
  const openCount = rows.filter((r) => isOpenTicket(r.t.status)).length;
  return (
    <VStack gap={5}>
      <PageHeader title="Complaints and maintenance" description="Raised by residents from the QR code in their room or a common area. A WhatsApp update is prepared when you resolve (simulated, not sent)." />
      <SegmentedControl label="Ticket filter" value={tab} onChange={(v) => setTab(v as typeof tab)}>
        <SegmentedControlItem value="open" label={`Open (${openCount})`} />
        <SegmentedControlItem value="done" label={`Resolved and closed (${rows.length - openCount})`} />
      </SegmentedControl>
      <Table<Row> data={shown} columns={cols} idKey={(r) => r.t.id} verticalAlign="top" />
    </VStack>
  );
}
