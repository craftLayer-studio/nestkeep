"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useAction } from "@/lib/client";
import { PageHeader } from "./ui";

type Code = { id: string; kind: "room" | "common" | "join"; label: string; propertyName: string; url: string; image: string };

const KIND = { room: { label: "Room", hint: "Complaints, menu, meal opt-out, resident page" }, common: { label: "Common area", hint: "Complaints, menu, visitor sign-in" }, join: { label: "Join form", hint: "New resident move-in form with KYC and consent" } } as const;

export function QrSheetView({ codes, properties }: { codes: Code[]; properties: Array<{ id: string; name: string }> }) {
  const act = useAction();
  const [propertyId, setPropertyId] = useState<string | undefined>(properties[0]?.id);
  const [label, setLabel] = useState("");
  return (
    <VStack gap={5}>
      <PageHeader
        title="QR sheet"
        description="Print and stick one in every room, at the gate and in the dining hall. Residents and visitors scan with the phone camera: no app, no login."
        actions={<Button label="Print" variant="primary" onClick={() => window.print()} />}
      />
      <Card variant="muted">
        <HStack gap={3} vAlign="end" wrap="wrap">
          <Selector label="Property" value={propertyId} onChange={(v) => setPropertyId(v ?? undefined)} options={properties.map((p) => ({ value: p.id, label: p.name }))} />
          <TextInput label="New common-area QR" placeholder="Laundry room" value={label} onChange={setLabel} />
          <Button
            label="Add QR"
            isDisabled={!label.trim() || !propertyId}
            clickAction={async () => {
              const ok = await act("/api/staff/inventory", { action: "qr", propertyId, label }, "QR code added");
              if (ok) setLabel("");
            }}
          />
        </HStack>
      </Card>
      <Grid columns={{ minWidth: 220, max: 4, repeat: "fill" }} gap={4}>
        {codes.map((c) => (
          <Card key={c.id}>
            <VStack gap={2} hAlign="center">
              <Badge label={KIND[c.kind].label} variant={c.kind === "join" ? "purple" : c.kind === "room" ? "blue" : "teal"} />
              {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data URI generated on the server */}
              <img src={c.image} alt={`QR code for ${c.label}`} width={180} height={180} />
              <Heading level={3} justify="center">
                {c.label}
              </Heading>
              <Text type="supporting" color="secondary" justify="center">
                {c.kind === "room" ? `${c.propertyName} · ` : ""}
                {KIND[c.kind].hint}
              </Text>
              <Link href={c.url} type="supporting">
                Open link
              </Link>
            </VStack>
          </Card>
        ))}
      </Grid>
    </VStack>
  );
}
