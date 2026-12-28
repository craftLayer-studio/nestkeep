"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { VStack } from "@astryxdesign/core/VStack";
import { formatDateTime, formatPhone, MESSAGE_STATUS_LABELS } from "@/domain";
import type { listOutbox } from "@/server/store/outbox";
import { useAction } from "@/lib/client";
import { PageHeader } from "./ui";

type Row = Awaited<ReturnType<typeof listOutbox>>[number] & Record<string, unknown>;

export function MessagesView({ rows }: { rows: Row[] }) {
  const act = useAction();
  const [text, setText] = useState("Refer a friend who moves in this month and get ₹1,000 off your next rent.");
  const cols: TableColumn<Row>[] = [
    { key: "when", header: "When", width: proportional(1), renderCell: (r) => formatDateTime(new Date(r.m.createdAt).getTime()) },
    {
      key: "to",
      header: "To",
      width: proportional(2),
      renderCell: (r) => (
        <VStack gap={0.5}>
          <Text>{r.residentName ?? (r.m.template === "owner_digest" ? "Owner (digest)" : "Unknown")}</Text>
          <Text type="supporting" color="secondary">
            {formatPhone(r.m.toPhone)}
          </Text>
        </VStack>
      ),
    },
    {
      key: "kind",
      header: "Type",
      width: proportional(1),
      renderCell: (r) => (
        <VStack gap={0.5} hAlign="start">
          <Badge label={r.m.kind === "service" ? "Service" : "Offer"} variant={r.m.kind === "service" ? "blue" : "purple"} />
          <Text type="supporting" color="secondary">
            {r.m.template.replace(/_/g, " ")}
          </Text>
        </VStack>
      ),
    },
    { key: "body", header: "Message", width: proportional(5), renderCell: (r) => <Text>{r.m.body}</Text> },
    {
      key: "status",
      header: "Status",
      width: proportional(1),
      renderCell: (r) => (
        <VStack gap={0.5} hAlign="start">
          <Badge label={MESSAGE_STATUS_LABELS[r.m.status]} variant={r.m.status === "skipped" ? "neutral" : "info"} />
          {r.m.reason ? <Text type="supporting">{r.m.reason}</Text> : null}
        </VStack>
      ),
    },
  ];
  return (
    <VStack gap={5}>
      <PageHeader title="WhatsApp outbox" description="Every message NestKeep prepared. Nothing leaves this server: WhatsApp is simulated." />
      <Banner status="info" title="Simulated, not sent" description="No WhatsApp provider is connected, so residents get none of these. Consent is already checked: residents who did not opt in show as skipped." />
      <Card variant="muted">
        <VStack gap={3}>
          <Heading level={2}>Prepare an offer or announcement</Heading>
          <TextArea label="Message" value={text} onChange={setText} maxLength={500} rows={3} />
          <HStack>
            <Button
              label="Prepare for current residents"
              variant="primary"
              clickAction={async () => void (await act<{ prepared: number; skipped: number }>("/api/staff/messages", { text }, (r) => `Prepared for ${r.prepared} (simulated, not sent); ${r.skipped} skipped (no offers consent)`))}
            />
          </HStack>
        </VStack>
      </Card>
      <Table<Row> data={rows} columns={cols} idKey={(r) => r.m.id} verticalAlign="top" />
    </VStack>
  );
}
