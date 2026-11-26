"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import type { Org } from "@/server/store/org";
import { parseRupees, postJson, useAction } from "@/lib/client";
import { PageHeader } from "./ui";

type Prop = { id: string; name: string; rooms: Array<{ id: string; number: string; beds: number }> };

export function SettingsView({ org, properties }: { org: Org; properties: Prop[] }) {
  const act = useAction();
  const router = useRouter();
  const [s, setS] = useState({
    name: org.name,
    upiVpa: org.upiVpa,
    payeeName: org.payeeName,
    dueDay: String(org.dueDay),
    lateFeePerDay: String(org.lateFeePerDay / 100),
    lateFeeGraceDays: String(org.lateFeeGraceDays),
    lateFeeCap: String(org.lateFeeCap / 100),
    noticeDays: String(org.noticeDays),
  });
  const set = (k: keyof typeof s) => (v: string) => setS((x) => ({ ...x, [k]: v }));

  const [prop, setProp] = useState({ name: "", address: "", city: "Bengaluru", genderPolicy: "mixed", foodIncluded: true, licenceNo: "" });
  const [room, setRoom] = useState({ propertyId: properties[0]?.id as string | undefined, number: "", floor: "1" });
  const allRooms = properties.flatMap((p) => p.rooms.map((r) => ({ ...r, propertyName: p.name })));
  const [bed, setBed] = useState({ roomId: allRooms[0]?.id as string | undefined, label: "", rent: "9000", deposit: "18000" });

  return (
    <VStack gap={6}>
      <PageHeader title="Settings" description="Rent rules, UPI, properties, rooms and beds." />

      <VStack gap={3}>
        <Heading level={2}>Rent rules and UPI</Heading>
        <Grid columns={{ minWidth: 240, max: 3, repeat: "fit" }} gap={3}>
          <TextInput label="Business name" value={s.name} onChange={set("name")} />
          <TextInput label="UPI ID for rent" value={s.upiVpa} onChange={set("upiVpa")} description="Money goes straight to this account" />
          <TextInput label="Payee name shown in UPI apps" value={s.payeeName} onChange={set("payeeName")} />
          <TextInput label="Rent due day of month" inputMode="numeric" value={s.dueDay} onChange={set("dueDay")} />
          <TextInput label="Late fee per day (₹)" inputMode="decimal" value={s.lateFeePerDay} onChange={set("lateFeePerDay")} />
          <TextInput label="Grace days before late fee" inputMode="numeric" value={s.lateFeeGraceDays} onChange={set("lateFeeGraceDays")} />
          <TextInput label="Late fee cap per month (₹)" inputMode="decimal" value={s.lateFeeCap} onChange={set("lateFeeCap")} />
          <TextInput label="Notice period (days)" inputMode="numeric" value={s.noticeDays} onChange={set("noticeDays")} />
        </Grid>
        <Text type="supporting" color="secondary">
          Late fees must match the clause in your rent agreement. Get the clause checked locally before you charge them.
        </Text>
        <HStack>
          <Button
            label="Save settings"
            variant="primary"
            clickAction={async () =>
              void (await act(
                "/api/staff/settings",
                {
                  name: s.name,
                  upiVpa: s.upiVpa,
                  payeeName: s.payeeName,
                  dueDay: Number(s.dueDay),
                  lateFeePerDay: parseRupees(s.lateFeePerDay),
                  lateFeeGraceDays: Number(s.lateFeeGraceDays),
                  lateFeeCap: parseRupees(s.lateFeeCap),
                  noticeDays: Number(s.noticeDays),
                },
                "Settings saved",
              ))
            }
          />
        </HStack>
      </VStack>

      <Divider />
      <Grid columns={{ minWidth: 300, max: 3, repeat: "fit" }} gap={4}>
        <Card>
          <VStack gap={3}>
            <Heading level={3}>Add a property</Heading>
            <TextInput label="Name" value={prop.name} onChange={(v) => setProp({ ...prop, name: v })} />
            <TextInput label="Address" value={prop.address} onChange={(v) => setProp({ ...prop, address: v })} />
            <TextInput label="City" value={prop.city} onChange={(v) => setProp({ ...prop, city: v })} />
            <Selector
              label="Who stays"
              value={prop.genderPolicy}
              onChange={(v) => setProp({ ...prop, genderPolicy: v ?? "mixed" })}
              options={[
                { value: "boys", label: "Boys" },
                { value: "girls", label: "Girls" },
                { value: "mixed", label: "Mixed / co-living" },
              ]}
            />
            <TextInput label="PG licence number" value={prop.licenceNo} onChange={(v) => setProp({ ...prop, licenceNo: v })} isOptional />
            <CheckboxInput label="Food included" value={prop.foodIncluded} onChange={(v) => setProp({ ...prop, foodIncluded: v })} />
            <Button
              label="Add property"
              clickAction={async () => {
                const ok = await act("/api/staff/inventory", { action: "property", ...prop }, "Property added with a join QR and a gate QR");
                if (ok) setProp({ ...prop, name: "", address: "", licenceNo: "" });
              }}
            />
          </VStack>
        </Card>
        <Card>
          <VStack gap={3}>
            <Heading level={3}>Add a room</Heading>
            <Selector label="Property" value={room.propertyId} onChange={(v) => setRoom({ ...room, propertyId: v ?? undefined })} options={properties.map((p) => ({ value: p.id, label: p.name }))} />
            <TextInput label="Room number" value={room.number} onChange={(v) => setRoom({ ...room, number: v })} />
            <TextInput label="Floor" inputMode="numeric" value={room.floor} onChange={(v) => setRoom({ ...room, floor: v })} />
            <Button
              label="Add room"
              clickAction={async () => {
                const ok = await act("/api/staff/inventory", { action: "room", propertyId: room.propertyId, number: room.number, floor: Number(room.floor) }, "Room added with its own QR code");
                if (ok) setRoom({ ...room, number: "" });
              }}
            />
          </VStack>
        </Card>
        <Card>
          <VStack gap={3}>
            <Heading level={3}>Add a bed</Heading>
            <Selector
              label="Room"
              value={bed.roomId}
              onChange={(v) => setBed({ ...bed, roomId: v ?? undefined })}
              hasSearch
              options={allRooms.map((r) => ({ value: r.id, label: `Room ${r.number}`, description: `${r.propertyName} · ${r.beds} beds` }))}
            />
            <TextInput label="Bed label" placeholder="A" value={bed.label} onChange={(v) => setBed({ ...bed, label: v })} />
            <TextInput label="Rent per month (₹)" inputMode="decimal" value={bed.rent} onChange={(v) => setBed({ ...bed, rent: v })} />
            <TextInput label="Deposit (₹)" inputMode="decimal" value={bed.deposit} onChange={(v) => setBed({ ...bed, deposit: v })} />
            <Button
              label="Add bed"
              clickAction={async () => {
                const ok = await act("/api/staff/inventory", { action: "bed", roomId: bed.roomId, label: bed.label, rent: parseRupees(bed.rent), deposit: parseRupees(bed.deposit) }, "Bed added");
                if (ok) setBed({ ...bed, label: "" });
              }}
            />
          </VStack>
        </Card>
      </Grid>

      {org.isDemo ? (
        <>
          <Divider />
          <Banner
            status="warning"
            title="Reset the demo"
            description="Deletes everything in the demo business and loads fresh demo data. You will be signed out."
            endContent={
              <Button
                label="Reset demo data"
                variant="destructive"
                clickAction={async () => {
                  await postJson("/api/demo/reset");
                  router.push("/login");
                }}
              />
            }
          />
        </>
      ) : null}
    </VStack>
  );
}
