"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { postJson } from "@/lib/client";

export function LoginForm({ demoAccounts }: { demoAccounts: Array<{ label: string; phone: string }> }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string>();

  const sendCode = async () => {
    setError(undefined);
    try {
      const r = await postJson<{ demoCode: string | null }>("/api/auth/otp", { phone });
      setDemoCode(r.demoCode);
      setStep("code");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const verify = async () => {
    setError(undefined);
    try {
      const r = await postJson<{ role: string }>("/api/auth/verify", { phone, code });
      router.push(r.role === "owner" ? "/app" : "/app/tickets");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Center minHeight="100dvh" padding={4}>
      <Card maxWidth={420} width="100%">
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={1}>Sign in to NestKeep</Heading>
            <Text color="secondary">Owners and wardens sign in with their mobile number and a one-time code.</Text>
          </VStack>
          {error ? <Banner status="error" title={error} /> : null}
          {step === "phone" ? (
            <VStack gap={3}>
              <TextInput label="Mobile number" type="tel" inputMode="tel" value={phone} onChange={setPhone} placeholder="98450 12345" onEnter={sendCode} />
              <Button label="Get a code" variant="primary" clickAction={sendCode} />
            </VStack>
          ) : (
            <VStack gap={3}>
              {demoCode ? (
                <Banner status="info" title={`Demo code: ${demoCode}`} description="Shown on screen because this is the demo business." />
              ) : (
                <Banner status="info" title="No code can be delivered yet" description="SMS and WhatsApp are not connected, so only the demo accounts below can sign in here." />
              )}
              <TextInput label="6-digit code" inputMode="numeric" value={code} onChange={setCode} onEnter={verify} hasAutoFocus />
              <HStack gap={2}>
                <Button label="Sign in" variant="primary" clickAction={verify} />
                <Button label="Change number" variant="ghost" onClick={() => setStep("phone")} />
              </HStack>
            </VStack>
          )}
          {demoAccounts.length ? (
            <VStack gap={2}>
              <Text type="label">Demo accounts (fictional)</Text>
              {demoAccounts.map((a) => (
                <HStack key={a.phone} gap={2} hAlign="between" vAlign="center">
                  <Text type="supporting">{a.label}</Text>
                  <Button label={`Use ${a.phone}`} size="sm" onClick={() => { setPhone(a.phone); setStep("phone"); }} />
                </HStack>
              ))}
            </VStack>
          ) : null}
          <Link href="/">Back to the NestKeep home page</Link>
        </VStack>
      </Card>
    </Center>
  );
}
