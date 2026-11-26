"use client";

import type { ReactNode } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Center } from "@astryxdesign/core/Center";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

/** Mobile-first frame for pages opened from a QR code or a WhatsApp link. */
export function PublicFrame({ children, isDemo, orgName }: { children: ReactNode; isDemo: boolean; orgName: string }) {
  return (
    <Center axis="horizontal">
      <VStack as="main" gap={5} padding={4} paddingBlockEnd={10} maxWidth={560} width="100%">
        <HStack hAlign="between" vAlign="center">
          <Text type="label" color="secondary">
            {orgName}
          </Text>
          {isDemo ? <Badge label="Demo" variant="warning" /> : null}
        </HStack>
        {children}
        <Text type="supporting" color="secondary" justify="center">
          Powered by NestKeep · No app or login needed
        </Text>
      </VStack>
    </Center>
  );
}
