"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { List, ListItem } from "@astryxdesign/core/List";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import {
  canChangeOptOut,
  CATEGORY_LABELS,
  CONSENT_TEXT,
  cutoffLabel,
  depositDue,
  formatDate,
  formatINR,
  formatMonth,
  MEAL_LABELS,
  MEALS,
  type TicketCategory,
} from "@/domain";
import type { portalFor } from "@/server/store/portal";
import { useAction } from "@/lib/client";
import { PublicFrame } from "./PublicFrame";
import { InvoiceBadge, TicketBadge } from "./ui";

type Data = Omit<Awaited<ReturnType<typeof portalFor>>, "resident">;
type Props = Data & {
  token: string;
  now: number;
  resident: { name: string; status: string; consentService: boolean; consentMarketing: boolean; policeStatus: string };
};

export function ResidentPortalView(p: Props) {
  const act = useAction();
  const url = `/api/public/resident/${p.token}`;
  const [confirmNotice, setConfirmNotice] = useState(false);
  const due = p.invoices.filter((i) => i.view.balance > 0);
  const totalDue = due.reduce((s, i) => s + i.view.balance, 0);
  const active = p.resident.status === "active";

  return (
    <PublicFrame isDemo={p.org.isDemo} orgName={p.org.name}>
      <VStack gap={1}>
        <Heading level={1}>Hi {p.resident.name.split(" ")[0]}</Heading>
        <Text color="secondary">
          {p.property.name}
          {p.bed ? ` · Room ${p.bed.room}, bed ${p.bed.label}` : ""}
        </Text>
      </VStack>
      {p.resident.status === "applicant" ? <Banner status="info" title="Your move-in form is with the owner" description="This page fills in once your bed is confirmed." /> : null}
      {p.resident.status === "exited" ? <Banner status="info" title="You have moved out" description="Thank you for staying with us." /> : null}

      {p.invoices.length ? (
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Rent</Heading>
            {totalDue > 0 ? (
              <Text>
                You owe <Text weight="bold">{formatINR(totalDue)}</Text>.
              </Text>
            ) : (
              <Text>All paid. Thank you!</Text>
            )}
            {due.map((i) =>
              i.payLink ? (
                <VStack key={i.invoice.id} gap={1}>
                  <Button label={`Pay ${formatINR(i.view.balance)} for ${formatMonth(i.invoice.month)} by UPI`} variant="primary" href={i.payLink} />
                  <Text type="supporting" color="secondary">
                    Opens GPay, PhonePe, Paytm or any UPI app. Money goes straight to the owner; they confirm it here.
                  </Text>
                </VStack>
              ) : null,
            )}
            <List hasDividers density="compact">
              {p.invoices.map((i) => (
                <ListItem
                  key={i.invoice.id}
                  label={`${formatMonth(i.invoice.month)}: ${formatINR(i.view.total)}`}
                  description={
                    <Text type="supporting" color="secondary">
                      {`Due ${formatDate(i.invoice.dueDate)} · paid ${formatINR(i.view.paid)}${i.view.lateFee ? ` · late fee ${formatINR(i.view.lateFee)}` : ""}`}
                    </Text>
                  }
                  endContent={<InvoiceBadge status={i.view.status} />}
                />
              ))}
            </List>
          </VStack>
        </Card>
      ) : null}

      {active && p.property.foodIncluded ? (
        <VStack gap={3}>
          <Heading level={2}>Meals</Heading>
          <Text type="supporting" color="secondary">
            Switch off a meal you will skip, so the kitchen cooks less. Closes: breakfast {cutoffLabel("breakfast")}, lunch {cutoffLabel("lunch")}, dinner {cutoffLabel("dinner")}.
          </Text>
          {p.days.map((d) => (
            <Card key={d}>
              <VStack gap={2}>
                <Heading level={3}>{d === p.today ? "Today" : formatDate(d)}</Heading>
                {MEALS.map((m) => {
                  const skipping = p.optOuts.includes(`${d}:${m}`);
                  const open = canChangeOptOut(d, m, p.now);
                  const menu = p.menus.find((x) => x.date === d && x.meal === m)?.items;
                  return (
                    <Switch
                      key={m}
                      label={`${MEAL_LABELS[m]}${skipping ? " (skipping)" : ""}`}
                      description={menu ?? "Menu not posted yet"}
                      value={!skipping}
                      isDisabled={!open}
                      disabledMessage="Cut-off has passed"
                      labelPosition="start"
                      labelSpacing="spread"
                      width="100%"
                      changeAction={async (eating) => void (await act(url, { action: "meal", date: d, meal: m, skip: !eating }, eating ? `${MEAL_LABELS[m]} back on` : `${MEAL_LABELS[m]} skipped`))}
                    />
                  );
                })}
              </VStack>
            </Card>
          ))}
        </VStack>
      ) : null}

      {active ? (
        <VStack gap={3}>
          <HStack hAlign="between" vAlign="center">
            <Heading level={2}>Complaints</Heading>
            {p.roomQrToken ? <Button label="Raise a complaint" size="sm" href={`/q/${p.roomQrToken}`} /> : null}
          </HStack>
          {p.tickets.length ? (
            <List hasDividers density="compact">
              {p.tickets.map((t) => (
                <ListItem key={t.id} label={`${CATEGORY_LABELS[t.category as TicketCategory] ?? t.category}: ${t.description}`} description={t.assignee ? `With ${t.assignee}` : undefined} endContent={<TicketBadge status={t.status} />} />
              ))}
            </List>
          ) : (
            <Text color="secondary">No complaints raised from this number.</Text>
          )}
        </VStack>
      ) : null}

      {p.tenancy && p.tenancy.status !== "ended" ? (
        <VStack gap={3}>
          <Heading level={2}>Deposit and moving out</Heading>
          <Text>
            Deposit received: {formatINR(p.tenancy.depositPaid)} of {formatINR(p.tenancy.deposit)}.
            {depositDue(p.tenancy.deposit, p.tenancy.depositPaid) ? ` ${formatINR(depositDue(p.tenancy.deposit, p.tenancy.depositPaid))} is due.` : ""} Tell the owner if this is wrong.
          </Text>
          {p.tenancy.status === "notice" && p.tenancy.expectedExit ? (
            <Banner status="info" title={`Notice given. Expected move-out ${formatDate(p.tenancy.expectedExit)}.`} description="The deposit received is settled at exit, after any dues and damages." />
          ) : confirmNotice ? (
            <Card variant="muted">
              <VStack gap={2}>
                <Text>Your notice period is {p.tenancy.noticeDays} days from today. Rent is due until you leave. Continue?</Text>
                <HStack gap={2}>
                  <Button label="Yes, give notice" variant="destructive" clickAction={async () => void (await act(url, { action: "notice" }, "Notice recorded. The owner sees it in NestKeep."))} />
                  <Button label="Cancel" variant="ghost" onClick={() => setConfirmNotice(false)} />
                </HStack>
              </VStack>
            </Card>
          ) : (
            <HStack>
              <Button label="Give notice" onClick={() => setConfirmNotice(true)} />
            </HStack>
          )}
        </VStack>
      ) : null}

      <Divider />
      <VStack gap={3}>
        <Heading level={2}>WhatsApp preferences</Heading>
        <Switch
          label="Stay updates"
          description={CONSENT_TEXT.service}
          value={p.resident.consentService}
          changeAction={async (v) => void (await act(url, { action: "consent", purpose: "service", granted: v }, "Saved"))}
        />
        <Switch
          label="Offers"
          description={CONSENT_TEXT.marketing}
          value={p.resident.consentMarketing}
          changeAction={async (v) => void (await act(url, { action: "consent", purpose: "marketing", granted: v }, "Saved"))}
        />
        <HStack gap={2} vAlign="center">
          <Text type="supporting" color="secondary">
            Police verification:
          </Text>
          <Badge label={p.resident.policeStatus.replace("_", " ")} />
        </HStack>
      </VStack>
    </PublicFrame>
  );
}
