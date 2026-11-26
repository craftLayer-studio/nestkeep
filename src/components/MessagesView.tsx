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
import { formatDateTime, formatPhone } from "@/domain";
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
          <Badge label={r.m.status === "sent" ? "Sent" : "Skipped"} variant={r.m.status === "sent" ? "success" : "neutral"} />
          {r.m.reason ? <Text type="supporting">{r.m.reason}</Text> : null}
        </VStack>
      ),
    },
  ];
  return (
    <VStack gap={5}>
      <PageHeader title="WhatsApp outbox" description="Every message NestKeep would send. Nothing leaves this server: the WhatsApp adapter is simulated." />
      <Banner status="info" title="Simulated messaging" description="A WhatsApp Business (BSP) adapter replaces the simulated one in production. Consent is checked in the adapter, so offers never reach residents who did not opt in." />
      <Card variant="muted">
        <VStack gap={3}>
          <Heading level={2}>Send an offer or announcement</Heading>
          <TextArea label="Message" value={text} onChange={setText} maxLength={500} rows={3} />
          <HStack>
            <Button
              label="Send to current residents"
              variant="primary"
              clickAction={async () => void (await act<{ sent: number; skipped: number }>("/api/staff/messages", { text }, (r) => `Sent to ${r.sent}; ${r.skipped} skipped (no offers consent)`))}
            />
          </HStack>
        </VStack>
      </Card>
      <Table<Row> data={rows} columns={cols} idKey={(r) => r.m.id} verticalAlign="top" />
    </VStack>
  );
}
