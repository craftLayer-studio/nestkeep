"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Heading } from "@astryxdesign/core/Heading";
import { List, ListItem } from "@astryxdesign/core/List";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { CATEGORY_LABELS, cutoffLabel, MEAL_LABELS, MEALS, TICKET_CATEGORIES, type Meal } from "@/domain";
import { postJson } from "@/lib/client";
import { PublicFrame } from "./PublicFrame";

type Props = {
  token: string;
  org: { name: string; isDemo: boolean };
  place: { label: string; kind: "room" | "common"; propertyName: string; room: string | null };
  menu: Array<{ meal: Meal; items: string }>;
};

export function QrPageView({ token, org, place, menu }: Props) {
  const [tab, setTab] = useState<"ticket" | "menu" | "visitor" | "me">(place.kind === "common" && place.label.includes("gate") ? "visitor" : "ticket");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const url = `/api/public/qr/${token}`;
  const run = async (body: Record<string, unknown>, ok: (r: Record<string, unknown>) => string) => {
    setError(undefined);
    setDone(undefined);
    try {
      setDone(ok(await postJson<Record<string, unknown>>(url, body)));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const [category, setCategory] = useState<string | undefined>(undefined);
  const [description, setDescription] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [vName, setVName] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vPurpose, setVPurpose] = useState("");
  const [vRoom, setVRoom] = useState("");
  const [vNotice, setVNotice] = useState(false);
  const [mePhone, setMePhone] = useState("");

  return (
    <PublicFrame isDemo={org.isDemo} orgName={org.name}>
      <VStack gap={1}>
        <Heading level={1}>{place.room ? `Room ${place.room}` : place.label.split(": ").pop()}</Heading>
        <Text color="secondary">{place.propertyName}</Text>
      </VStack>
      <SegmentedControl
        label="What do you need?"
        value={tab}
        layout="fill"
        onChange={(v) => {
          setTab(v as typeof tab);
          setDone(undefined);
          setError(undefined);
        }}
      >
        <SegmentedControlItem value="ticket" label="Report" />
        <SegmentedControlItem value="menu" label="Menu" />
        <SegmentedControlItem value="visitor" label="Visitor" />
        <SegmentedControlItem value="me" label="My page" />
      </SegmentedControl>
      {error ? <Banner status="error" title={error} /> : null}
      {done ? <Banner status="success" title={done} /> : null}

      {tab === "ticket" ? (
        <VStack gap={3}>
          <Heading level={2}>Report a problem</Heading>
          <Selector label="What is wrong?" value={category} onChange={(v) => setCategory(v ?? undefined)} options={TICKET_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))} presentation="adaptive" />
          <TextArea label="Describe it" value={description} onChange={setDescription} placeholder="Geyser not working since morning" maxLength={1000} />
          <TextInput label="Your name" value={name} onChange={setName} />
          <TextInput label="Mobile number" type="tel" inputMode="tel" value={phone} onChange={setPhone} isOptional description="Shows the complaint on your resident page" />
          <Button
            label="Send to the warden"
            variant="primary"
            isDisabled={!category || !description.trim() || !name.trim()}
            clickAction={async () => {
              await run({ action: "ticket", category, description, name, phone }, (r) => `Complaint ${String(r.ref)} raised. The warden can see it now.`);
              setDescription("");
            }}
          />
        </VStack>
      ) : null}

      {tab === "menu" ? (
        <VStack gap={3}>
          <Heading level={2}>Today&apos;s menu</Heading>
          {menu.length ? (
            <List hasDividers>
              {MEALS.map((m) => (
                <ListItem key={m} label={MEAL_LABELS[m]} description={<Text>{menu.find((x) => x.meal === m)?.items ?? "Not set yet"}</Text>} />
              ))}
            </List>
          ) : (
            <Text color="secondary">No menu posted for today.</Text>
          )}
          <Text type="supporting" color="secondary">
            Skipping a meal? Open your resident page (My page) and switch it off before the cut-off: breakfast {cutoffLabel("breakfast")}, lunch {cutoffLabel("lunch")}, dinner {cutoffLabel("dinner")}.
          </Text>
        </VStack>
      ) : null}

      {tab === "visitor" ? (
        <VStack gap={3}>
          <Heading level={2}>Visitor sign-in</Heading>
          <TextInput label="Your name" value={vName} onChange={setVName} />
          <TextInput label="Mobile number" type="tel" inputMode="tel" value={vPhone} onChange={setVPhone} />
          <TextInput label="Purpose" value={vPurpose} onChange={setVPurpose} placeholder="Parent visit, delivery, friend" />
          {place.room ? null : <TextInput label="Room you are visiting" value={vRoom} onChange={setVRoom} />}
          <CheckboxInput
            label="I agree that my name, number, purpose and visit time are recorded in the visitor log for the safety of residents."
            value={vNotice}
            onChange={setVNotice}
          />
          <Button
            label="Sign in"
            variant="primary"
            isDisabled={!vName.trim() || !vPhone.trim() || !vPurpose.trim() || !vNotice}
            clickAction={async () => run({ action: "visitor", name: vName, phone: vPhone, purpose: vPurpose, hostRoom: vRoom, acceptNotice: vNotice }, () => "Signed in. Please ask the warden to call the resident: messages are simulated for now, not sent.")}
          />
        </VStack>
      ) : null}

      {tab === "me" ? (
        <VStack gap={3}>
          <Heading level={2}>Open my resident page</Heading>
          <Text color="secondary">Pay rent by UPI, skip meals, see your complaints and give notice. WhatsApp is simulated for now, so ask the owner for your private link.</Text>
          <TextInput label="Your mobile number" type="tel" inputMode="tel" value={mePhone} onChange={setMePhone} />
          <Button
            label="Ask for my link"
            variant="primary"
            clickAction={async () => run({ action: "portal-link", phone: mePhone }, () => `If the number is registered, a message with the link was prepared (simulated, not sent). ${org.isDemo ? "Demo: see it in the owner's WhatsApp outbox." : "The owner can show it to you."}`)}
          />
        </VStack>
      ) : null}
    </PublicFrame>
  );
}
