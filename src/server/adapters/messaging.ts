import { and, eq } from "drizzle-orm";
import { maySend, type MessageKind } from "@/domain";
import type { Db } from "../db/client";
import { outbox } from "../db/schema";
import { newId } from "../ids";

export interface OutgoingMessage {
  orgId: string;
  toPhone: string;
  residentId?: string | null;
  kind: MessageKind;
  template: string;
  body: string;
  /** Same key twice = send once (for reminders). */
  dedupeKey?: string;
  consent: { service: boolean; marketing: boolean };
}

export type SendResult = { status: "sent" | "skipped" | "duplicate"; reason?: string };

/** WhatsApp (and later SMS/email) sender. Real BSP adapters implement the same interface. */
export interface MessageSender {
  send(db: Db, msg: OutgoingMessage): Promise<SendResult>;
}

/**
 * Simulated WhatsApp: writes every message to the outbox table, which the owner sees in the UI.
 * Consent is enforced here so no caller can skip it.
 */
export const simulatedWhatsApp: MessageSender = {
  async send(db, msg) {
    if (msg.dedupeKey) {
      const existing = await db
        .select({ id: outbox.id })
        .from(outbox)
        .where(and(eq(outbox.orgId, msg.orgId), eq(outbox.dedupeKey, msg.dedupeKey)))
        .limit(1);
      if (existing.length) return { status: "duplicate" };
    }
    const allowed = maySend(msg.kind, msg.consent);
    const reason = allowed ? null : `No ${msg.kind} consent`;
    await db.insert(outbox).values({
      id: newId(),
      orgId: msg.orgId,
      channel: "whatsapp",
      toPhone: msg.toPhone,
      residentId: msg.residentId ?? null,
      kind: msg.kind,
      template: msg.template,
      body: msg.body,
      status: allowed ? "sent" : "skipped",
      reason,
      dedupeKey: msg.dedupeKey ?? null,
    });
    return allowed ? { status: "sent" } : { status: "skipped", reason: reason ?? undefined };
  },
};

export function messenger(): MessageSender {
  return simulatedWhatsApp;
}
