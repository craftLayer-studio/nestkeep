"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { CONSENT_TEXT, KYC_APPLICANT_DAYS, KYC_RETENTION_DAYS, NOTICE_VERSION } from "@/domain";
import { postJson } from "@/lib/client";
import { PublicFrame } from "./PublicFrame";

export function JoinForm({ token, org, propertyName }: { token: string; org: { name: string; isDemo: boolean; noticeDays: number; dueDay: number }; propertyName: string }) {
  const [f, setF] = useState({ name: "", phone: "", email: "", gender: undefined as string | undefined, occupation: "", emergencyName: "", emergencyPhone: "" });
  const [acceptRules, setAcceptRules] = useState(false);
  const [consentService, setConsentService] = useState(false);
  const [consentMarketing, setConsentMarketing] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<{ demoPortalToken: string | null } | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  if (result) {
    return (
      <PublicFrame isDemo={org.isDemo} orgName={org.name}>
        <Banner status="success" title="Form received" description={`Thank you, ${f.name.split(" ")[0]}. The owner of ${propertyName} will confirm your bed and share KYC steps.`} />
        {result.demoPortalToken ? (
          <Text>
            Demo: <Link href={`/r/${result.demoPortalToken}`}>open your resident page</Link>.
          </Text>
        ) : (
          <Text>Ask the owner for your resident page link.</Text>
        )}
        <Text color="secondary">
          If this number was already on file, its saved details and choices were not changed. Ask the owner about them. WhatsApp messages are simulated for now, so none was sent.
        </Text>
      </PublicFrame>
    );
  }

  return (
    <PublicFrame isDemo={org.isDemo} orgName={org.name}>
      <VStack gap={1}>
        <Heading level={1}>Move-in form</Heading>
        <Text color="secondary">{propertyName}</Text>
      </VStack>
      {error ? <Banner status="error" title={error} /> : null}
      <VStack gap={3}>
        <TextInput label="Full name (as on ID)" value={f.name} onChange={set("name")} />
        <TextInput label="Mobile number" type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} placeholder="98450 12345" />
        <TextInput label="Email" type="email" value={f.email} onChange={set("email")} isOptional />
        <Selector
          label="Gender"
          value={f.gender}
          onChange={(v) => setF((x) => ({ ...x, gender: v ?? undefined }))}
          isOptional
          options={[
            { value: "female", label: "Female" },
            { value: "male", label: "Male" },
            { value: "other", label: "Other" },
          ]}
        />
        <TextInput label="College or employer" value={f.occupation} onChange={set("occupation")} isOptional />
        <TextInput label="Emergency contact name" value={f.emergencyName} onChange={set("emergencyName")} />
        <TextInput label="Emergency contact mobile" type="tel" inputMode="tel" value={f.emergencyPhone} onChange={set("emergencyPhone")} />
      </VStack>
      <Card variant="muted">
        <VStack gap={2}>
          <Heading level={2}>House rules and privacy notice</Heading>
          <List listStyle="disc" density="compact">
            <ListItem label={`Rent is due on day ${org.dueDay} of each month. A late fee applies after the grace period, as per the rent agreement.`} />
            <ListItem label={`Give ${org.noticeDays} days' notice before moving out. The deposit is refunded after dues and damages.`} />
            <ListItem label="Visitors sign in at the gate. No overnight guests without the warden's approval." />
            <ListItem label="We collect your details and ID to run your stay and for police tenant verification as required by law." />
            <ListItem label="Aadhaar files are not accepted. Show the card at the desk, where only the last 4 digits are saved, or give another ID." />
            <ListItem
              label={`Other ID files are encrypted. They are kept while you stay and for ${KYC_RETENTION_DAYS} days after you move out, or ${KYC_APPLICANT_DAYS} days if you never move in. After that they are deleted the next time staff open NestKeep. The ID type and the last 4 characters of its number stay on your record.`}
            />
          </List>
          <Text type="supporting" color="secondary">
            Notice version {NOTICE_VERSION}. You can withdraw WhatsApp consent anytime from your resident page. WhatsApp messages are simulated for now: none is sent.
          </Text>
        </VStack>
      </Card>
      <VStack gap={3}>
        <CheckboxInput label="I have read and accept the house rules and privacy notice" value={acceptRules} onChange={setAcceptRules} isRequired />
        <CheckboxInput label={CONSENT_TEXT.service} value={consentService} onChange={setConsentService} isOptional />
        <CheckboxInput label={CONSENT_TEXT.marketing} value={consentMarketing} onChange={setConsentMarketing} isOptional />
      </VStack>
      <Button
        label="Submit"
        variant="primary"
        isDisabled={!acceptRules}
        clickAction={async () => {
          setError(undefined);
          try {
            setResult(await postJson(`/api/public/join/${token}`, { ...f, acceptRules, consentService, consentMarketing }));
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      />
    </PublicFrame>
  );
}
