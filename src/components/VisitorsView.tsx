"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { formatDateTime, formatPhone } from "@/domain";
import type { listVisitors } from "@/server/store/visitors";
import { useAction } from "@/lib/client";
import { PageHeader } from "./ui";

type Row = Awaited<ReturnType<typeof listVisitors>>[number] & Record<string, unknown>;

export function VisitorsView({ rows }: { rows: Row[] }) {
  const act = useAction();
  const inside = rows.filter((r) => !r.v.outAt).length;
  const cols: TableColumn<Row>[] = [
    {
      key: "who",
      header: "Visitor",
      width: proportional(2),
      renderCell: (r) => (
        <VStack gap={0.5}>
          <Text>{r.v.name}</Text>
          <Text type="supporting" color="secondary">
            {formatPhone(r.v.phone)} · {r.v.purpose}
          </Text>
        </VStack>
      ),
    },
    { key: "host", header: "Visiting", width: proportional(2), renderCell: (r) => `${r.propertyName.replace(/^Demo Nest /, "")} · Room ${r.v.hostRoom}${r.hostName ? ` (${r.hostName})` : ""}` },
    { key: "in", header: "In", width: proportional(1), renderCell: (r) => formatDateTime(new Date(r.v.inAt).getTime()) },
    {
      key: "out",
      header: "Out",
      width: proportional(1),
      renderCell: (r) =>
        r.v.outAt ? (
          formatDateTime(new Date(r.v.outAt).getTime())
        ) : (
          <VStack gap={1} hAlign="start">
            <Badge label="Inside" variant="warning" />
            <Button label="Check out" size="sm" clickAction={async () => void (await act("/api/staff/visitors", { visitorId: r.v.id }, "Checked out"))} />
          </VStack>
        ),
    },
  ];
  return (
    <VStack gap={5}>
      <PageHeader title="Visitor log" description={`Last 7 days. ${inside} visitor${inside === 1 ? "" : "s"} inside now. Visitors sign in by scanning the gate QR. Call the host yourself: the WhatsApp message to them is simulated, not sent.`} />
      <Table<Row> data={rows} columns={cols} idKey={(r) => r.v.id} />
    </VStack>
  );
}
