"use client";

import type { ReactNode } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { BedStatus, InvoiceStatus, PoliceStatus, TicketStatus } from "@/domain";
import { POLICE_LABELS, TICKET_STATUS_LABELS } from "@/domain";

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <HStack hAlign="between" vAlign="center" gap={4} wrap="wrap">
      <VStack gap={1}>
        <Heading level={1}>{title}</Heading>
        {description ? (
          <Text type="body" color="secondary">
            {description}
          </Text>
        ) : null}
      </VStack>
      {actions ? (
        <HStack gap={2} wrap="wrap">
          {actions}
        </HStack>
      ) : null}
    </HStack>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <Card>
      <VStack gap={1}>
        <Text type="label" color="secondary">
          {label}
        </Text>
        <Heading level={2} accessibilityLevel={3}>
          {value}
        </Heading>
        {hint ? (
          <Text type="supporting" color="secondary">
            {hint}
          </Text>
        ) : null}
      </VStack>
    </Card>
  );
}

const BED: Record<BedStatus, { label: string; variant: "success" | "warning" | "info" | "neutral" | "error" }> = {
  occupied: { label: "Occupied", variant: "success" },
  notice: { label: "On notice", variant: "warning" },
  reserved: { label: "Reserved", variant: "info" },
  vacant: { label: "Vacant", variant: "error" },
  blocked: { label: "Blocked", variant: "neutral" },
};
export const BedBadge = ({ status }: { status: BedStatus }) => <Badge label={BED[status].label} variant={BED[status].variant} />;

const INV: Record<InvoiceStatus, { label: string; variant: "success" | "warning" | "info" | "error" }> = {
  paid: { label: "Paid", variant: "success" },
  partial: { label: "Part paid", variant: "warning" },
  due: { label: "Due", variant: "info" },
  overdue: { label: "Overdue", variant: "error" },
};
export const InvoiceBadge = ({ status }: { status: InvoiceStatus }) => <Badge label={INV[status].label} variant={INV[status].variant} />;

const TK: Record<TicketStatus, "error" | "warning" | "success" | "neutral"> = { open: "error", in_progress: "warning", resolved: "success", closed: "neutral" };
export const TicketBadge = ({ status }: { status: TicketStatus }) => <Badge label={TICKET_STATUS_LABELS[status]} variant={TK[status]} />;

const PS: Record<PoliceStatus, "neutral" | "info" | "warning" | "success" | "error"> = {
  not_started: "neutral",
  packet_ready: "info",
  submitted: "warning",
  verified: "success",
  rejected: "error",
};
export const PoliceBadge = ({ status }: { status: PoliceStatus }) => <Badge label={POLICE_LABELS[status]} variant={PS[status]} />;

import type { DateInputProps } from "@astryxdesign/core/DateInput";
/** Astryx DateInput's ISO date type, from our plain "YYYY-MM-DD" strings. */
export type DateValue = NonNullable<DateInputProps["value"]>;
export const asDateValue = (s: string | undefined) => s as DateValue | undefined;
