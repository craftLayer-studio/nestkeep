/**
 * What happened to a message. No provider is connected, so a message is written down ("prepared") and
 * never leaves the server. Rows saved before this wording say "sent"; they were not sent either.
 */
export const MESSAGE_STATUSES = ["prepared", "sent", "skipped"] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const MESSAGE_STATUS_LABELS: Record<MessageStatus, string> = {
  prepared: "Prepared, not sent",
  sent: "Prepared, not sent",
  skipped: "Skipped",
};
