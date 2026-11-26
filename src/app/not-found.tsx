"use client";

import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Center } from "@astryxdesign/core/Center";

export default function NotFound() {
  return (
    <Center minHeight="100dvh" padding={4}>
      <EmptyState title="Page not found" description="This QR code or link is not valid any more. Ask your warden for a new one." actions={<Button label="Go to NestKeep" href="/" />} />
    </Center>
  );
}
