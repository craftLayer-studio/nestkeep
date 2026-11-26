export const TICKET_CATEGORIES = ["water", "electrical", "wifi", "cleaning", "plumbing", "furniture", "food", "security", "other"] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  water: "Water",
  electrical: "Electrical",
  wifi: "Wi-Fi",
  cleaning: "Cleaning",
  plumbing: "Plumbing",
  furniture: "Furniture",
  food: "Food",
  security: "Security",
  other: "Other",
};

export const TICKET_STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
};

const NEXT: Record<TicketStatus, TicketStatus[]> = {
  open: ["in_progress", "resolved"],
  in_progress: ["resolved", "open"],
  resolved: ["closed", "open"],
  closed: [],
};

export class InvalidTicketTransition extends Error {}

export function transitionTicket(from: TicketStatus, to: TicketStatus): TicketStatus {
  if (!NEXT[from].includes(to)) throw new InvalidTicketTransition(`Cannot move a ticket from ${from} to ${to}`);
  return to;
}

export function nextTicketStatuses(from: TicketStatus): TicketStatus[] {
  return NEXT[from];
}

/** Target resolution time per category, in hours. */
export const SLA_HOURS: Record<TicketCategory, number> = {
  water: 6,
  electrical: 6,
  security: 2,
  plumbing: 12,
  wifi: 12,
  food: 12,
  cleaning: 24,
  furniture: 48,
  other: 48,
};

export function isOpenTicket(status: TicketStatus): boolean {
  return status === "open" || status === "in_progress";
}

/** True when an unresolved ticket is past its SLA. */
export function slaBreached(category: TicketCategory, createdAt: number, status: TicketStatus, now: number): boolean {
  if (!isOpenTicket(status)) return false;
  return now - createdAt > SLA_HOURS[category] * 3_600_000;
}
