import type { MessageKind } from "@/domain";
import { messenger } from "../adapters/messaging";
import { appUrl } from "../config";
import type { Db } from "../db/client";
import type { residents } from "../db/schema";

type Resident = typeof residents.$inferSelect;

export const portalUrl = (r: Pick<Resident, "portalToken">) => `${appUrl()}/r/${r.portalToken}`;

/** Prepare a WhatsApp message to a resident through the messaging adapter (consent enforced there). */
export function notifyResident(
  db: Db,
  r: Resident,
  msg: { kind: MessageKind; template: string; body: string; dedupeKey?: string; userRequested?: boolean },
) {
  return messenger().send(db, {
    orgId: r.orgId,
    toPhone: r.phone,
    residentId: r.id,
    kind: msg.kind,
    template: msg.template,
    body: msg.body,
    dedupeKey: msg.dedupeKey,
    // A message the person asked for just now (their own login link) is a direct reply, not a campaign.
    consent: msg.userRequested ? { service: true, marketing: false } : { service: r.consentService, marketing: r.consentMarketing },
  });
}
