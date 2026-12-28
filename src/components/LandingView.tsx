"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

const FEATURES = [
  { title: "Bed board", body: "Every bed across every building: occupied, vacant, on notice, reserved or blocked. Assign a new resident in two taps." },
  { title: "Rent ledger and reminders", body: "Monthly invoices, part payments, late fees by your rule, UPI payment links, and reminder messages prepared 3 days before, on the day, and after. WhatsApp is simulated for now: nothing is sent." },
  { title: "Room QR complaints", body: "A QR in every room and common area. Residents report a leaking tap without calling you; the warden sees it with an SLA clock." },
  { title: "Move-in, KYC and police verification", body: "Digital move-in form, encrypted ID files, no Aadhaar files, consent records and a police-verification status for each resident." },
  { title: "Meal opt-out", body: "Residents skip a meal before the cut-off. The kitchen sees how many to cook for, so less food is wasted." },
  { title: "Visitor log, notice and deposits", body: "Visitors sign in at the gate QR. Notice periods, expected exits and deposit settlement statements in one place." },
];

export function LandingView({ demo }: { demo: { room: string | null; gate: string | null; join: string | null } }) {
  return (
    <Center axis="horizontal">
      <VStack as="main" gap={8} padding={6} maxWidth={1080} width="100%">
        <HStack hAlign="between" vAlign="center" wrap="wrap" gap={3}>
          <Heading level={3} accessibilityLevel={2}>
            NestKeep
          </Heading>
          <HStack gap={2}>
            <Button label="Staff sign in" href="/login" variant="ghost" />
            <Button label="Try the demo" href="/login" variant="primary" />
          </HStack>
        </HStack>

        <VStack gap={4} maxWidth={760}>
          <Badge label="For PGs, hostels and co-living in India" variant="yellow" />
          <Heading level={1} type="display-2">
            Full beds, rent on time, zero chasing.
          </Heading>
          <Text type="large" color="secondary">
            NestKeep runs the daily business of a PG with 20 to 500 beds: who sleeps where, who has paid, what is broken, how many will eat dinner, and who is at the gate. Residents use a QR code and a private link. No app to install.
          </Text>
          <HStack gap={2} wrap="wrap">
            <Button label="Try the demo" href="/login" variant="primary" size="lg" />
            {demo.room ? <Button label="Scan a room QR (demo)" href={demo.room} size="lg" /> : null}
          </HStack>
        </VStack>

        <Grid columns={{ minWidth: 280, max: 3, repeat: "fit" }} gap={4}>
          {FEATURES.map((f) => (
            <Card key={f.title}>
              <VStack gap={2}>
                <Heading level={2} accessibilityLevel={3}>
                  {f.title}
                </Heading>
                <Text color="secondary">{f.body}</Text>
              </VStack>
            </Card>
          ))}
        </Grid>

        <Divider />
        <VStack gap={3}>
          <Heading level={2}>Try the demo</Heading>
          <Text color="secondary">
            The demo is a fictional business, Demo Nest Living, with two PGs in Bengaluru. Every name and number is made up. WhatsApp messages are simulated, not sent, and no real money moves.
          </Text>
          <List listStyle="decimal">
            <ListItem label={<Text>Sign in as the owner. The one-time code shows on screen in the demo.</Text>} />
            <ListItem label={<Text>Open the dashboard: occupancy, rent collected against due, defaulters and open complaints.</Text>} />
            {demo.room ? (
              <ListItem label={<Text>Be a resident: <Link href={demo.room}>open a room QR page</Link> and raise a complaint. It appears on the warden&apos;s screen.</Text>} />
            ) : null}
            {demo.join ? (
              <ListItem label={<Text>Be a new resident: <Link href={demo.join}>fill the move-in form</Link>, then assign a bed from the bed board.</Text>} />
            ) : null}
            {demo.gate ? <ListItem label={<Text>Be a visitor: <Link href={demo.gate}>sign in at the gate QR</Link>.</Text>} /> : null}
            <ListItem label={<Text>Run the rent reminders and see the messages in the WhatsApp outbox.</Text>} />
          </List>
        </VStack>

        <Divider />
        <VStack gap={2}>
          <Heading level={2}>Pricing</Heading>
          <Text color="secondary">From ₹20 per bed per month (minimum ₹499). Pro adds KYC, meal opt-out, visitor log and deposits at ₹35 per bed. Annual billing gets 2 months free.</Text>
        </VStack>

        <Divider />
        <VStack gap={1}>
          <Text type="supporting" color="secondary">
            NestKeep is a <Link href="https://craftlayer.store">CraftLayer Studio</Link> product · <Link href="https://nestkeep.craftlayer.store">nestkeep.craftlayer.store</Link>
          </Text>
          <Text type="supporting" color="secondary">
            Support: <Link href="mailto:nestkeep@craftlayer.store">nestkeep@craftlayer.store</Link> · General: <Link href="mailto:hello@craftlayer.store">hello@craftlayer.store</Link> · Commercial licences:{" "}
            <Link href="mailto:licensing@craftlayer.store">licensing@craftlayer.store</Link>
          </Text>
        </VStack>
      </VStack>
    </Center>
  );
}
