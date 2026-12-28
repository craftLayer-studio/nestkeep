"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DateInput } from "@astryxdesign/core/DateInput";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { depositDue, formatDate, formatINR, formatPhone, type BedStatus, type OccupancySummary } from "@/domain";
import type { BoardBed, BoardProperty } from "@/server/store/inventory";
import { parseRupees, useAction } from "@/lib/client";
import { asDateValue, BedBadge, PageHeader } from "./ui";

type Applicant = { id: string; name: string; propertyId: string; phone: string };

export function BedBoardView({ board, summary, applicants, today, canEdit }: { board: BoardProperty[]; summary: OccupancySummary; applicants: Applicant[]; today: string; canEdit: boolean }) {
  const act = useAction();
  const [filter, setFilter] = useState<"all" | BedStatus>("all");
  const [assign, setAssign] = useState<{ bed: BoardBed; room: string; propertyId: string } | null>(null);
  const [residentId, setResidentId] = useState<string | undefined>(undefined);
  const [startDate, setStartDate] = useState<string | undefined>(today);
  const [deposit, setDeposit] = useState("0");
  const depositReceived = parseRupees(deposit);

  const options = assign ? applicants.filter((a) => a.propertyId === assign.propertyId) : [];

  return (
    <VStack gap={6}>
      <PageHeader
        title="Bed board"
        description={`${summary.total} beds · ${summary.occupancyPct}% occupied · ${summary.counts.vacant} vacant · ${summary.counts.notice} on notice · ${summary.counts.reserved} reserved`}
      />
      <SegmentedControl label="Filter beds" value={filter} onChange={(v) => setFilter(v as typeof filter)}>
        <SegmentedControlItem value="all" label={`All (${summary.total})`} />
        <SegmentedControlItem value="vacant" label={`Vacant (${summary.counts.vacant})`} />
        <SegmentedControlItem value="notice" label={`On notice (${summary.counts.notice})`} />
        <SegmentedControlItem value="reserved" label={`Reserved (${summary.counts.reserved})`} />
        <SegmentedControlItem value="occupied" label={`Occupied (${summary.counts.occupied})`} />
      </SegmentedControl>

      {applicants.length ? (
        <Text color="secondary">
          {applicants.length} applicant{applicants.length > 1 ? "s" : ""} waiting for a bed: {applicants.map((a) => a.name).join(", ")}. Pick a vacant bed and tap Assign.
        </Text>
      ) : null}

      {board.map((p) => (
        <VStack key={p.id} gap={3}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Heading level={2}>{p.name}</Heading>
            <Badge label={p.genderPolicy === "boys" ? "Boys" : p.genderPolicy === "girls" ? "Girls" : "Mixed"} variant="blue" />
          </HStack>
          <Text type="supporting" color="secondary">
            {p.address}, {p.city}
            {p.licenceNo ? ` · Licence ${p.licenceNo}` : ""}
          </Text>
          <Grid columns={{ minWidth: 260, max: 4, repeat: "fill" }} gap={4}>
            {p.rooms
              .filter((r) => filter === "all" || r.beds.some((b) => b.status === filter))
              .map((r) => (
                <Card key={r.id}>
                  <VStack gap={2}>
                    <HStack hAlign="between" vAlign="center">
                      <Heading level={3}>Room {r.number}</Heading>
                      <Text type="supporting" color="secondary">
                        Floor {r.floor} · {r.beds.length} sharing
                      </Text>
                    </HStack>
                    <List density="compact" hasDividers>
                      {r.beds.map((b) => (
                        <ListItem
                          key={b.id}
                          label={b.resident ? <Link href={`/app/residents/${b.resident.id}`}>{`Bed ${b.label}: ${b.resident.name}`}</Link> : `Bed ${b.label}`}
                          description={
                            <VStack gap={1} hAlign="start">
                              <Text type="supporting" color="secondary">
                                {b.status === "notice" && b.expectedExit
                                  ? `Leaves ${formatDate(b.expectedExit)}`
                                  : b.status === "reserved" && b.startDate
                                    ? `Moves in ${formatDate(b.startDate)}`
                                    : `${formatINR(b.rent)} / month`}
                              </Text>
                              {canEdit && (b.status === "vacant" || b.status === "blocked") ? (
                                <HStack gap={1}>
                                  {b.status === "vacant" ? (
                                    <Button
                                      label="Assign"
                                      size="sm"
                                      onClick={() => {
                                        setAssign({ bed: b, room: r.number, propertyId: p.id });
                                        setResidentId(undefined);
                                        setStartDate(today);
                                        setDeposit("0");
                                      }}
                                    />
                                  ) : null}
                                  <Button
                                    label={b.status === "blocked" ? "Unblock" : "Block"}
                                    size="sm"
                                    variant="ghost"
                                    clickAction={async () => void (await act("/api/staff/inventory", { action: "block", bedId: b.id, blocked: b.status !== "blocked" }, "Bed updated"))}
                                  />
                                </HStack>
                              ) : null}
                            </VStack>
                          }
                          endContent={<BedBadge status={b.status} />}
                        />
                      ))}
                    </List>
                  </VStack>
                </Card>
              ))}
          </Grid>
          <Divider />
        </VStack>
      ))}

      <Dialog isOpen={assign !== null} onOpenChange={(o) => !o && setAssign(null)} purpose="form" width={440} padding={6}>
        {assign ? (
          <VStack gap={4}>
            <Heading level={2}>
              Assign room {assign.room}, bed {assign.bed.label}
            </Heading>
            <Text color="secondary">
              Rent {formatINR(assign.bed.rent)} a month, deposit {formatINR(assign.bed.deposit)}. The first invoice is created straight away.
            </Text>
            {options.length ? (
              <Selector
                label="Applicant"
                value={residentId}
                onChange={(v) => setResidentId(v ?? undefined)}
                options={options.map((a) => ({ value: a.id, label: a.name, description: formatPhone(a.phone) }))}
              />
            ) : (
              <Text>No applicants for this property yet. Share the join QR from the QR sheet.</Text>
            )}
            <DateInput label="Move-in date" value={asDateValue(startDate)} onChange={setStartDate} />
            <TextInput
              label="Deposit received now (₹)"
              inputMode="decimal"
              value={deposit}
              onChange={setDeposit}
              description={
                Number.isNaN(depositReceived)
                  ? "Enter an amount in rupees, or 0"
                  : `Only money you already have. ${formatINR(depositDue(assign.bed.deposit, Math.round(depositReceived * 100)))} will show as due.`
              }
            />
            <HStack gap={2}>
              <Button
                label="Confirm move-in"
                variant="primary"
                isDisabled={!residentId || !startDate || Number.isNaN(depositReceived)}
                clickAction={async () => {
                  const ok = await act("/api/staff/residents", { action: "move-in", residentId, bedId: assign.bed.id, startDate, depositReceived }, "Moved in. WhatsApp confirmation prepared (simulated, not sent).");
                  if (ok) setAssign(null);
                }}
              />
              <Button label="Cancel" variant="ghost" onClick={() => setAssign(null)} />
            </HStack>
          </VStack>
        ) : null}
      </Dialog>
    </VStack>
  );
}
