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
  /** Same key twice = one message (for reminders). */
  dedupeKey?: string;
  consent: { service: boolean; marketing: boolean };
}

export type SendResult = { status: "prepared" | "skipped" | "duplicate"; reason?: string };

/** WhatsApp (and later SMS/email) sender. Real BSP adapters implement the same interface. */
export interface MessageSender {
  send(db: Db, msg: OutgoingMessage): Promise<SendResult>;
}

/**
 * Simulated WhatsApp: writes every message to the outbox table, which the owner sees in the UI.
 * Nothing leaves the server, so a message is "prepared", never "sent".
 * Consent is enforced here so no caller can skip it.
 */
export const simulatedWhatsApp: MessageSender = {
  async send(db, msg) {
    const allowed = maySend(msg.kind, msg.consent);
    const reason = allowed ? null : `No ${msg.kind} consent`;
    const written = await db
      .insert(outbox)
      .values({
        id: newId(),
        orgId: msg.orgId,
        channel: "whatsapp",
        toPhone: msg.toPhone,
        residentId: msg.residentId ?? null,
        kind: msg.kind,
        template: msg.template,
        body: msg.body,
        status: allowed ? "prepared" : "skipped",
        reason,
        dedupeKey: msg.dedupeKey ?? null,
      })
      .onConflictDoNothing({ target: [outbox.orgId, outbox.dedupeKey] })
      .returning({ id: outbox.id });
    if (!written.length) return { status: "duplicate" };
    return allowed ? { status: "prepared" } : { status: "skipped", reason: reason ?? undefined };
  },
};

export function messenger(): MessageSender {
  return simulatedWhatsApp;
}
