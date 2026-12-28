"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { addMonths, formatDate, formatINR, formatMonth, type CollectionSummary, type InvoiceStatus } from "@/domain";
import type { LedgerRow } from "@/server/store/rent";
import { parseRupees, useAction } from "@/lib/client";
import { InvoiceBadge, PageHeader, StatTile } from "./ui";

type Row = LedgerRow & Record<string, unknown>;

export function RentView({ rows, month, today, summary }: { rows: LedgerRow[]; month: string; today: string; summary: CollectionSummary }) {
  const act = useAction();
  const [filter, setFilter] = useState<"all" | "open" | InvoiceStatus>("all");
  const [paying, setPaying] = useState<LedgerRow | null>(null);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<string | undefined>("upi");
  const [reference, setReference] = useState("");

  const shown = rows.filter((r) => filter === "all" || (filter === "open" ? r.view.balance > 0 : r.view.status === filter)) as Row[];
  const cols: TableColumn<Row>[] = [
    {
      key: "who",
      header: "Resident",
      width: proportional(2),
      renderCell: (r) => (
        <VStack gap={0.5}>
          <Link href={`/app/residents/${r.resident.id}`}>{r.resident.name}</Link>
          <Text type="supporting" color="secondary">
            {r.propertyName.replace(/^Demo Nest /, "")} · {r.room}-{r.bed}
          </Text>
        </VStack>
      ),
    },
    { key: "due", header: "Due", width: proportional(1), renderCell: (r) => formatDate(r.invoice.dueDate) },
    { key: "rent", header: "Rent", width: proportional(1), renderCell: (r) => <Text hasTabularNumbers>{formatINR(r.view.rent)}</Text> },
    {
      key: "fee",
      header: "Late fee",
      width: proportional(1),
      renderCell: (r) => <Text hasTabularNumbers>{r.invoice.lateFeeWaived ? "Waived" : formatINR(r.view.lateFee)}</Text>,
    },
    { key: "paid", header: "Paid", width: proportional(1), renderCell: (r) => <Text hasTabularNumbers>{formatINR(r.view.paid)}</Text> },
    { key: "bal", header: "Balance", width: proportional(1), renderCell: (r) => <Text hasTabularNumbers weight="semibold">{formatINR(r.view.balance)}</Text> },
    { key: "status", header: "Status", width: proportional(1), renderCell: (r) => <InvoiceBadge status={r.view.status} /> },
    {
      key: "actions",
      header: "",
      width: proportional(3),
      renderCell: (r) =>
        r.view.balance > 0 ? (
          <HStack gap={1} wrap="wrap">
            <Button
              label="Record payment"
              size="sm"
              variant="primary"
              onClick={() => {
                setPaying(r);
                setAmount(String(r.view.balance / 100));
                setReference("");
                setMode("upi");
              }}
            />
            <Button label="Remind" size="sm" clickAction={async () => void (await act("/api/staff/rent", { action: "remind", invoiceId: r.invoice.id }, `Reminder prepared for ${r.resident.name} (simulated, not sent)`))} />
            {r.view.lateFee > 0 || r.invoice.lateFeeWaived ? (
              <Button
                label={r.invoice.lateFeeWaived ? "Restore fee" : "Waive fee"}
                size="sm"
                variant="ghost"
                clickAction={async () => void (await act("/api/staff/rent", { action: "waive", invoiceId: r.invoice.id, waived: !r.invoice.lateFeeWaived }, "Late fee updated"))}
              />
            ) : null}
            {r.payLink ? (
              <Link href={r.payLink} tooltip="UPI intent link: opens any UPI app on a phone">
                UPI link
              </Link>
            ) : null}
          </HStack>
        ) : (
          <Text type="supporting" color="secondary">
            Settled
          </Text>
        ),
    },
  ];

  return (
    <VStack gap={5}>
      <PageHeader
        title={`Rent ledger: ${formatMonth(month)}`}
        description="Balances, late fees and statuses are worked out on the server from invoices and payments."
        actions={
          <>
            <Button label="Previous month" href={`/app/rent?month=${addMonths(month, -1)}`} />
            {month < today.slice(0, 7) ? <Button label="Next month" href={`/app/rent?month=${addMonths(month, 1)}`} /> : null}
            <Button label="Create missing invoices" clickAction={async () => void (await act<{ created: number }>("/api/staff/rent", { action: "generate", month }, (r) => `${r.created} invoices created`))} />
            <Button
              label="Run reminders"
              variant="primary"
              clickAction={async () => void (await act<{ prepared: number; skipped: number; alreadyPrepared: number }>("/api/staff/rent", { action: "run-reminders" }, (r) => `${r.prepared} prepared (simulated, not sent), ${r.skipped} skipped, ${r.alreadyPrepared} prepared before`))}
            />
          </>
        }
      />
      <Grid columns={{ minWidth: 200, max: 4, repeat: "fit" }} gap={4}>
        <StatTile label="Billed" value={formatINR(summary.billed)} hint="Rent plus late fees" />
        <StatTile label="Collected" value={formatINR(summary.collected)} hint={`${summary.collectedPct}% of billed`} />
        <StatTile label="Outstanding" value={formatINR(summary.outstanding)} />
        <StatTile label="Overdue residents" value={String(summary.defaulters)} />
      </Grid>
      <SegmentedControl label="Filter invoices" value={filter} onChange={(v) => setFilter(v as typeof filter)}>
        <SegmentedControlItem value="all" label="All" />
        <SegmentedControlItem value="open" label="Unpaid" />
        <SegmentedControlItem value="overdue" label="Overdue" />
        <SegmentedControlItem value="partial" label="Part paid" />
        <SegmentedControlItem value="paid" label="Paid" />
      </SegmentedControl>
      <Table<Row> data={shown} columns={cols} idKey={(r) => r.invoice.id} />
      <Text type="supporting" color="secondary">
        Run reminders prepares a message for each unpaid invoice 3 days before, on the due day, and 3 and 7 days after, only for residents who opted in to WhatsApp updates. Messages are simulated, not sent, and appear in the outbox.
      </Text>

      <Dialog isOpen={paying !== null} onOpenChange={(o) => !o && setPaying(null)} purpose="form" width={420} padding={6}>
        {paying ? (
          <VStack gap={4}>
            <Heading level={2}>Record payment</Heading>
            <Text color="secondary">
              {paying.resident.name} · {formatMonth(paying.invoice.month)} · balance {formatINR(paying.view.balance)}. Part payments are fine.
            </Text>
            <TextInput label="Amount received (₹)" inputMode="decimal" value={amount} onChange={setAmount} />
            <Selector
              label="Mode"
              value={mode}
              onChange={(v) => setMode(v ?? undefined)}
              options={[
                { value: "upi", label: "UPI" },
                { value: "cash", label: "Cash" },
                { value: "bank", label: "Bank transfer" },
              ]}
            />
            <TextInput label="UPI / bank reference" value={reference} onChange={setReference} isOptional />
            <HStack gap={2}>
              <Button
                label="Save payment"
                variant="primary"
                clickAction={async () => {
                  const rupees = parseRupees(amount);
                  const ok = await act("/api/staff/rent", { action: "pay", invoiceId: paying.invoice.id, amount: rupees, expectedBalance: paying.view.balance / 100, mode, reference }, "Payment saved. Receipt prepared (simulated, not sent).");
                  if (ok) setPaying(null);
                }}
              />
              <Button label="Cancel" variant="ghost" onClick={() => setPaying(null)} />
            </HStack>
          </VStack>
        ) : null}
      </Dialog>
    </VStack>
  );
}
