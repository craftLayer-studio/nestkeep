/** DPDP Act 2023: separate, unticked, purpose-specific consent. */
export const CONSENT_PURPOSES = ["service", "marketing"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

export const NOTICE_VERSION = "2026-12-v2";

export const CONSENT_TEXT: Record<ConsentPurpose, string> = {
  service: "Send me rent reminders, receipts and updates about my stay on WhatsApp.",
  marketing: "Send me offers, referral rewards and news from this PG on WhatsApp.",
};

export type MessageKind = ConsentPurpose;

/** Whether a message of this kind may go to a person with these consents. */
export function maySend(kind: MessageKind, consent: { service: boolean; marketing: boolean }): boolean {
  return kind === "service" ? consent.service : consent.marketing;
}
