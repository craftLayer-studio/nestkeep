"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Selector } from "@astryxdesign/core/Selector";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useToast } from "@astryxdesign/core/Toast";
import { VStack } from "@astryxdesign/core/VStack";
import {
  ALLOWED_MIME,
  depositDue,
  DOC_LABELS,
  DOC_TYPES,
  formatDate,
  formatDateTime,
  formatINR,
  formatMonth,
  formatPhone,
  KYC_RETENTION_DAYS,
  MAX_DOC_BYTES,
  nextPoliceStatuses,
  POLICE_LABELS,
  settleDeposit,
  waMeLink,
  type DocType,
} from "@/domain";
import type { LedgerRow } from "@/server/store/rent";
import type { Resident } from "@/server/store/residents";
import type { Tenancy } from "@/server/store/tenancy";
import { parseRupees, useAction } from "@/lib/client";
import { InvoiceBadge, PageHeader, PoliceBadge } from "./ui";

type Doc = { id: string; docType: string; maskedNumber: string | null; hasFile: boolean; mime: string | null; retentionUntil: string | null; createdAt: Date };
type Consent = { id: string; purpose: string; granted: boolean; noticeVersion: string; channel: string; createdAt: Date };
type LRow = LedgerRow & Record<string, unknown>;

export function ResidentDetailView(props: {
  resident: Resident;
  portalLink: string | null;
  propertyName: string;
  tenancy: Tenancy | null;
  bed: { room: string; label: string } | null;
  ledger: LedgerRow[];
  docs: Doc[];
  consents: Consent[];
  isOwner: boolean;
  isDemo: boolean;
}) {
  const { resident: r, tenancy: t, isOwner } = props;
  const act = useAction();
  const router = useRouter();
  const showToast = useToast();
  const [docType, setDocType] = useState<string | undefined>("aadhaar");
  const [idNumber, setIdNumber] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [deleting, setDeleting] = useState<Doc | null>(null);
  const [depositText, setDepositText] = useState(String((t?.depositPaid ?? 0) / 100));
  const [policeRef, setPoliceRef] = useState(r.policeReference ?? "");
  const [dedLabel, setDedLabel] = useState("Cleaning and repairs");
  const [dedAmount, setDedAmount] = useState("0");

  const unpaid = props.ledger.reduce((s, l) => s + l.view.balance, 0);
  const dedPaise = Math.round((parseRupees(dedAmount) || 0) * 100);
  const depositReceived = parseRupees(depositText);
  const isAadhaar = docType === "aadhaar";
  const preview = t ? settleDeposit(t.depositPaid, unpaid, dedPaise ? [{ label: dedLabel, amount: dedPaise }] : []) : null;

  const upload = async () => {
    const form = new FormData();
    form.set("residentId", r.id);
    form.set("docType", docType ?? "");
    if (idNumber) form.set("idNumber", idNumber);
    if (file) form.set("file", file);
    const res = await fetch("/api/staff/documents", { method: "POST", body: form });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast({ body: json.error ?? "Upload failed", type: "error" });
      return;
    }
    showToast({ body: `Saved${json.maskedNumber ? ` as ${json.maskedNumber}` : ""}.${json.hasFile ? " File stored encrypted." : ""}` });
    setIdNumber("");
    setFile(null);
    router.refresh();
  };

  const deleteDoc = async (doc: Doc) => {
    const res = await fetch(`/api/staff/documents?id=${encodeURIComponent(doc.id)}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    setDeleting(null);
    if (!res.ok) {
      showToast({ body: json.error ?? "Could not delete it", type: "error" });
      return;
    }
    showToast({ body: "Document deleted" });
    router.refresh();
  };

  const fileNote = (d: Doc) => {
    if (!d.hasFile) return d.mime ? " · file deleted" : "";
    if (r.status === "active") return ` · file kept until ${KYC_RETENTION_DAYS} days after move-out`;
    return d.retentionUntil ? ` · file deleted after ${formatDate(d.retentionUntil)}` : "";
  };

  const ledgerCols: TableColumn<LRow>[] = [
    { key: "m", header: "Month", width: proportional(1), renderCell: (l) => formatMonth(l.invoice.month) },
    { key: "due", header: "Due", width: proportional(1), renderCell: (l) => formatDate(l.invoice.dueDate) },
    { key: "rent", header: "Rent", width: proportional(1), renderCell: (l) => formatINR(l.view.rent) },
    { key: "fee", header: "Late fee", width: proportional(1), renderCell: (l) => (l.invoice.lateFeeWaived ? "Waived" : formatINR(l.view.lateFee)) },
    { key: "paid", header: "Paid", width: proportional(1), renderCell: (l) => formatINR(l.view.paid) },
    { key: "bal", header: "Balance", width: proportional(1), renderCell: (l) => formatINR(l.view.balance) },
    { key: "s", header: "Status", width: proportional(1), renderCell: (l) => <InvoiceBadge status={l.view.status} /> },
  ];

  return (
    <VStack gap={6}>
      <PageHeader
        title={r.name}
        description={`${props.propertyName}${props.bed ? ` · Room ${props.bed.room}, bed ${props.bed.label}` : ""}`}
        actions={
          <>
            <Button label="WhatsApp (wa.me)" href={waMeLink(r.phone, `Hi ${r.name.split(" ")[0]}, `)} target="_blank" rel="noopener noreferrer" />
            {props.portalLink ? <Button label="Open resident page" href={props.portalLink} target="_blank" rel="noopener noreferrer" /> : null}
          </>
        }
      />
      {r.status === "applicant" ? <Banner status="info" title="Applicant: not in a bed yet" description="Assign a vacant bed from the bed board to move them in." endContent={<Button label="Go to bed board" href="/app/beds" size="sm" />} /> : null}

      <Grid columns={{ minWidth: 300, max: 2, repeat: "fit" }} gap={6}>
        <VStack gap={3}>
          <Heading level={2}>Details</Heading>
          <MetadataList>
            <MetadataListItem label="Phone">{formatPhone(r.phone)}</MetadataListItem>
            <MetadataListItem label="Email">{r.email ?? "Not given"}</MetadataListItem>
            <MetadataListItem label="Occupation">{r.occupation ?? "Not given"}</MetadataListItem>
            <MetadataListItem label="Emergency contact">{r.emergencyName ? `${r.emergencyName}, ${formatPhone(r.emergencyPhone ?? "")}` : "Not given"}</MetadataListItem>
            <MetadataListItem label="Rules accepted">{r.rulesAcceptedAt ? formatDateTime(new Date(r.rulesAcceptedAt).getTime()) : "No"}</MetadataListItem>
            <MetadataListItem label="WhatsApp updates">
              <Badge label={r.consentService ? "Opted in" : "Not opted in"} variant={r.consentService ? "success" : "neutral"} />
            </MetadataListItem>
            <MetadataListItem label="Offers">
              <Badge label={r.consentMarketing ? "Opted in" : "Not opted in"} variant={r.consentMarketing ? "success" : "neutral"} />
            </MetadataListItem>
          </MetadataList>
        </VStack>

        <VStack gap={3}>
          <Heading level={2}>Police verification</Heading>
          <HStack gap={2} vAlign="center">
            <PoliceBadge status={r.policeStatus} />
            {r.policeReference ? <Text type="supporting">Ref {r.policeReference}</Text> : null}
          </HStack>
          <Text type="supporting" color="secondary">
            NestKeep prepares and tracks the packet. The owner submits it on the state police portal (for example, Karnataka State Police tenant verification) and records the reference here.
          </Text>
          {nextPoliceStatuses(r.policeStatus).length ? (
            <VStack gap={2}>
              <TextInput label="Police portal reference" value={policeRef} onChange={setPoliceRef} isOptional />
              <HStack gap={2} wrap="wrap">
                {nextPoliceStatuses(r.policeStatus).map((s) => (
                  <Button
                    key={s}
                    label={`Mark ${POLICE_LABELS[s].toLowerCase()}`}
                    size="sm"
                    variant={s === "verified" ? "primary" : "secondary"}
                    clickAction={async () => void (await act("/api/staff/residents", { action: "police", residentId: r.id, status: s, reference: policeRef }, "Verification updated"))}
                  />
                ))}
              </HStack>
            </VStack>
          ) : null}
        </VStack>
      </Grid>

      <VStack gap={3}>
        <Heading level={2}>KYC documents</Heading>
        <Text type="supporting" color="secondary">
          Only the last 4 characters of an ID number are stored. Files are encrypted. After the date shown, a file is deleted the next time staff open NestKeep.
        </Text>
        <List hasDividers>
          {props.docs.map((d) => (
            <ListItem
              key={d.id}
              label={`${DOC_LABELS[d.docType as DocType] ?? d.docType}${d.maskedNumber ? `: ${d.maskedNumber}` : ""}`}
              description={
                <VStack gap={1} hAlign="start">
                  <Text type="supporting" color="secondary">
                    {`Added ${formatDateTime(new Date(d.createdAt).getTime())}${fileNote(d)}${d.hasFile && d.docType === "aadhaar" ? ". This file may show the full Aadhaar number. The owner should delete it." : ""}`}
                  </Text>
                  {isOwner ? (
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      {d.hasFile ? (
                        <Link href={`/api/staff/documents?id=${d.id}`} isExternalLink>
                          View file
                        </Link>
                      ) : null}
                      <Button label="Delete" size="sm" variant="ghost" onClick={() => setDeleting(d)} />
                    </HStack>
                  ) : null}
                </VStack>
              }
              endContent={!isOwner && d.hasFile ? <Badge label="File on record" /> : undefined}
            />
          ))}
        </List>
        {!props.docs.length ? <Text color="secondary">No documents yet.</Text> : null}
        <Card variant="muted">
          <VStack gap={3}>
            <Heading level={3}>Add a document</Heading>
            {props.isDemo ? <Banner status="warning" title="This is a demo: do not upload a real ID" description="Every visitor can sign in here and open the files. Use any sample picture." collapsible={false} /> : null}
            <Grid columns={{ minWidth: 220, max: 3, repeat: "fit" }} gap={3}>
              <Selector
                label="Type"
                value={docType}
                onChange={(v) => {
                  setDocType(v ?? undefined);
                  if (v === "aadhaar") setFile(null);
                }}
                options={DOC_TYPES.map((d) => ({ value: d, label: DOC_LABELS[d] }))}
              />
              <TextInput label="ID number" value={idNumber} onChange={setIdNumber} isOptional description="Only the last 4 characters are saved" />
              {isAadhaar ? null : (
                <FileInput label="Photo or PDF" value={file} onChange={(f) => setFile(Array.isArray(f) ? (f[0] ?? null) : f)} accept={ALLOWED_MIME.join(",")} maxSize={MAX_DOC_BYTES} isOptional />
              )}
            </Grid>
            <Text type="supporting" color="secondary">
              {isAadhaar ? "Aadhaar files are not accepted. Look at the card at the desk and save its number, or pick another ID to upload." : "Do not upload an Aadhaar card under another type."}
            </Text>
            <HStack>
              <Button label="Save document" variant="primary" clickAction={upload} isDisabled={!idNumber && !file} />
            </HStack>
          </VStack>
        </Card>
      </VStack>

      {t ? (
        <VStack gap={3}>
          <Heading level={2}>Stay, notice and deposit</Heading>
          <MetadataList columns="multi">
            <MetadataListItem label="Moved in">{formatDate(t.startDate)}</MetadataListItem>
            <MetadataListItem label="Rent">{formatINR(t.rent)} / month</MetadataListItem>
            <MetadataListItem label="Deposit agreed">{formatINR(t.deposit)}</MetadataListItem>
            <MetadataListItem label="Deposit received">{formatINR(t.depositPaid)}</MetadataListItem>
            {t.status !== "ended" && depositDue(t.deposit, t.depositPaid) ? <MetadataListItem label="Deposit due">{formatINR(depositDue(t.deposit, t.depositPaid))}</MetadataListItem> : null}
            <MetadataListItem label="Notice period">{t.noticeDays} days</MetadataListItem>
            <MetadataListItem label="Notice given">{t.noticeGivenOn ? formatDate(t.noticeGivenOn) : "No"}</MetadataListItem>
            <MetadataListItem label="Expected exit">{t.expectedExit ? formatDate(t.expectedExit) : "Not set"}</MetadataListItem>
            {t.status === "ended" ? (
              <MetadataListItem label="Settled">{`Refund ${formatINR(t.depositRefund ?? 0)}, deductions ${formatINR(t.depositDeductions ?? 0)}${t.depositDeductionNote ? ` (${t.depositDeductionNote})` : ""}`}</MetadataListItem>
            ) : null}
          </MetadataList>
          {isOwner && t.status !== "ended" ? (
            <HStack gap={2} vAlign="end" wrap="wrap">
              <TextInput
                label="Total deposit received so far (₹)"
                inputMode="decimal"
                value={depositText}
                onChange={setDepositText}
                description="Only money you already have"
              />
              <Button
                label="Save deposit"
                isDisabled={Number.isNaN(depositReceived) || Math.round(depositReceived * 100) === t.depositPaid}
                clickAction={async () =>
                  void (await act("/api/staff/residents", { action: "deposit", tenancyId: t.id, received: depositReceived, expected: t.depositPaid / 100 }, "Deposit saved. Message to the resident prepared (simulated, not sent)."))
                }
              />
            </HStack>
          ) : null}
          {isOwner && t.status === "active" ? (
            <HStack>
              <Button label="Record notice given today" clickAction={async () => void (await act("/api/staff/residents", { action: "notice", tenancyId: t.id }, "Notice recorded"))} />
            </HStack>
          ) : null}
          {isOwner && t.status === "notice" && preview ? (
            <Card variant="muted">
              <VStack gap={3}>
                <Heading level={3}>Exit and deposit settlement</Heading>
                <Grid columns={{ minWidth: 220, max: 2, repeat: "fit" }} gap={3}>
                  <TextInput label="Deduction reason" value={dedLabel} onChange={setDedLabel} />
                  <TextInput label="Deduction (₹)" inputMode="decimal" value={dedAmount} onChange={setDedAmount} />
                </Grid>
                <MetadataList columns="multi">
                  <MetadataListItem label="Deposit received">{formatINR(preview.deposit)}</MetadataListItem>
                  <MetadataListItem label="Unpaid rent">{formatINR(preview.unpaidDues)}</MetadataListItem>
                  <MetadataListItem label="Deductions">{formatINR(preview.deductions)}</MetadataListItem>
                  <MetadataListItem label="Refund">{formatINR(preview.refund)}</MetadataListItem>
                  {preview.stillOwed ? <MetadataListItem label="Still owed">{formatINR(preview.stillOwed)}</MetadataListItem> : null}
                </MetadataList>
                <HStack gap={2} wrap="wrap">
                  <Button
                    label="Settle and mark moved out"
                    variant="primary"
                    clickAction={async () =>
                      void (await act("/api/staff/residents", { action: "settle", tenancyId: t.id, deductions: dedPaise ? [{ label: dedLabel, amount: dedPaise / 100 }] : [] }, "Settled. Statement prepared (simulated, not sent)."))
                    }
                  />
                  <Button label="Withdraw notice" variant="ghost" clickAction={async () => void (await act("/api/staff/residents", { action: "withdraw-notice", tenancyId: t.id }, "Notice withdrawn"))} />
                </HStack>
              </VStack>
            </Card>
          ) : null}
        </VStack>
      ) : null}

      {props.ledger.length ? (
        <VStack gap={3}>
          <Heading level={2}>Rent ledger</Heading>
          <Table<LRow> data={props.ledger as LRow[]} columns={ledgerCols} idKey={(l) => l.invoice.id} />
        </VStack>
      ) : null}

      <VStack gap={3}>
        <Heading level={2}>Consent record</Heading>
        <List density="compact" hasDividers>
          {props.consents.map((c) => (
            <ListItem
              key={c.id}
              label={`${c.purpose === "service" ? "Stay updates" : "Offers"}: ${c.granted ? "granted" : "declined / withdrawn"}`}
              description={`${formatDateTime(new Date(c.createdAt).getTime())} · via ${c.channel.replace("_", " ")} · notice ${c.noticeVersion}`}
            />
          ))}
        </List>
      </VStack>

      <AlertDialog
        isOpen={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this document?"
        description="This deletes the ID record and its file for good. Rent and deposit records stay."
        actionLabel="Delete"
        onAction={() => (deleting ? deleteDoc(deleting) : undefined)}
      />
    </VStack>
  );
}
