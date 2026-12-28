"use client";

import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { formatDate, formatINR, formatMonth, formatPhone } from "@/domain";
import type { ownerDashboard } from "@/server/store/dashboard";
import { useAction } from "@/lib/client";
import { InvoiceBadge, PageHeader, StatTile } from "./ui";

type Data = Awaited<ReturnType<typeof ownerDashboard>>;
type Defaulter = Data["defaulters"][number] & Record<string, unknown>;
type Notice = Data["notices"][number] & Record<string, unknown>;

export function DashboardView({ data }: { data: Data }) {
  const act = useAction();
  const { occupancy, collection } = data;
  const defaulterCols: TableColumn<Defaulter>[] = [
    {
      key: "name",
      header: "Resident",
      width: proportional(2),
      renderCell: (r) => (
        <VStack gap={0.5}>
          <Link href={`/app/residents/${r.resident.id}`}>{r.resident.name}</Link>
          <Text type="supporting" color="secondary">
            {r.propertyName} · Room {r.room}-{r.bed} · {formatPhone(r.resident.phone)}
          </Text>
        </VStack>
      ),
    },
    { key: "month", header: "Month", width: proportional(1), renderCell: (r) => formatMonth(r.invoice.month) },
    { key: "late", header: "Days late", width: proportional(1), renderCell: (r) => String(r.view.daysLate) },
    { key: "balance", header: "Balance", width: proportional(1), renderCell: (r) => <Text hasTabularNumbers weight="semibold">{formatINR(r.view.balance)}</Text> },
    { key: "status", header: "Status", width: proportional(1), renderCell: (r) => <InvoiceBadge status={r.view.status} /> },
    {
      key: "act",
      header: "",
      width: proportional(1),
      renderCell: (r) => <Button label="Remind" size="sm" clickAction={async () => void (await act("/api/staff/rent", { action: "remind", invoiceId: r.invoice.id }, "Reminder prepared (simulated, not sent)"))} />,
    },
  ];
  const noticeCols: TableColumn<Notice>[] = [
    { key: "who", header: "Resident", width: proportional(2), renderCell: (n) => n.resident?.name ?? "" },
    { key: "bed", header: "Bed", width: proportional(2), renderCell: (n) => `${n.propertyName} · ${n.room}-${n.label}` },
    { key: "exit", header: "Moves out", width: proportional(1), renderCell: (n) => (n.expectedExit ? formatDate(n.expectedExit) : "") },
    { key: "rent", header: "Rent", width: proportional(1), renderCell: (n) => formatINR(n.rent) },
  ];

  return (
    <VStack gap={6}>
      <PageHeader
        title="Dashboard"
        description={`Today across all properties. Rent figures are for ${formatMonth(data.month)}.`}
        actions={
          <>
            <Button
              label="Run today's jobs"
              variant="primary"
              clickAction={async () =>
                void (await act<{ prepared: number; skipped: number; alreadyPrepared: number }>("/api/staff/rent", { action: "daily-jobs" }, (r) => `Prepared in the outbox (simulated, not sent): your digest and ${r.prepared} reminders. ${r.skipped} skipped (no consent), ${r.alreadyPrepared} prepared before`))
              }
            />
            <Button label="Open the outbox" href="/app/messages" />
          </>
        }
      />

      <Grid columns={{ minWidth: 200, max: 4, repeat: "fit" }} gap={4}>
        <StatTile label="Occupancy" value={`${occupancy.occupancyPct}%`} hint={`${occupancy.counts.occupied + occupancy.counts.notice} of ${occupancy.total - occupancy.counts.blocked} beds filled · ${occupancy.counts.vacant} vacant`} />
        <StatTile label="Rent collected" value={formatINR(collection.collected)} hint={`of ${formatINR(collection.billed)} due this month (${collection.collectedPct}%)`} />
        <StatTile label="Overdue" value={formatINR(data.totalOverdue)} hint={`${data.defaulters.length} residents late`} />
        <StatTile label="Open complaints" value={String(data.openTickets)} hint={data.breachedTickets ? `${data.breachedTickets} past SLA` : "All within SLA"} />
      </Grid>

      <VStack gap={2}>
        <ProgressBar label="Rent collected this month" value={collection.collected} max={Math.max(collection.billed, 1)} hasValueLabel />
      </VStack>

      <Grid columns={{ minWidth: 200, max: 4, repeat: "fit" }} gap={4}>
        <StatTile label="On notice (next 30 days)" value={String(data.notices.length)} hint="Beds to refill" />
        <StatTile label="Deposits held" value={formatINR(data.depositsHeld)} hint={data.depositsDue ? `${formatINR(data.depositsDue)} still due` : "Refundable at exit"} />
        <StatTile label="Police verified" value={`${data.police.verified} / ${data.police.total}`} hint="Current residents" />
        <StatTile label="New applicants" value={String(data.applicants)} hint={<Link href="/app/beds">Assign a bed</Link>} />
      </Grid>

      <Divider />
      <HStack hAlign="between" vAlign="center">
        <Heading level={2}>Defaulters</Heading>
        <Link href="/app/rent">Full rent ledger</Link>
      </HStack>
      <Table<Defaulter> data={data.defaulters as Defaulter[]} columns={defaulterCols} idKey={(r) => r.invoice.id} />

      <Divider />
      <Heading level={2}>Moving out soon</Heading>
      <Table<Notice> data={data.notices as Notice[]} columns={noticeCols} idKey="id" />

      <Divider />
      <Heading level={2}>WhatsApp in the last 30 days (simulated, not sent)</Heading>
      <Grid columns={{ minWidth: 200, max: 4, repeat: "fit" }} gap={4}>
        <StatTile label="Service messages prepared" value={String(data.messages.servicePrepared)} hint="Reminders, receipts, updates" />
        <StatTile label="Offers prepared" value={String(data.messages.marketingPrepared)} hint="Only for opted-in residents" />
        <StatTile label="Skipped for consent" value={String(data.messages.serviceSkipped + data.messages.marketingSkipped)} hint="Not opted in" />
      </Grid>
    </VStack>
  );
}
