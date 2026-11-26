export const DOC_TYPES = ["aadhaar", "pan", "college_id", "employee_id", "passport", "driving_licence", "photo"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const DOC_LABELS: Record<DocType, string> = {
  aadhaar: "Aadhaar (masked)",
  pan: "PAN",
  college_id: "College ID",
  employee_id: "Employee ID",
  passport: "Passport",
  driving_licence: "Driving licence",
  photo: "Photo",
};

export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const MAX_DOC_BYTES = 4 * 1024 * 1024;

/** Keep only the last 4 characters of an ID number: "1234 5678 9012" -> "XXXX XXXX 9012". */
export function maskIdNumber(type: DocType, raw: string): string {
  const clean = raw.replace(/[\s-]/g, "").toUpperCase();
  if (clean.length < 4) return "XXXX";
  const last4 = clean.slice(-4);
  if (type === "aadhaar") return `XXXX XXXX ${last4}`;
  return `${"X".repeat(Math.max(0, clean.length - 4))}${last4}`;
}

export function validateIdNumber(type: DocType, raw: string): string | null {
  const clean = raw.replace(/[\s-]/g, "").toUpperCase();
  if (type === "aadhaar" && !/^\d{12}$/.test(clean)) return "Aadhaar number must be 12 digits";
  if (type === "pan" && !/^[A-Z]{5}\d{4}[A-Z]$/.test(clean)) return "PAN must look like ABCDE1234F";
  if (clean.length > 30) return "ID number is too long";
  return null;
}

/** Police verification: owner prepares the packet and submits it on the state portal. */
export const POLICE_STATUSES = ["not_started", "packet_ready", "submitted", "verified", "rejected"] as const;
export type PoliceStatus = (typeof POLICE_STATUSES)[number];

export const POLICE_LABELS: Record<PoliceStatus, string> = {
  not_started: "Not started",
  packet_ready: "Packet ready",
  submitted: "Submitted to police",
  verified: "Verified",
  rejected: "Rejected",
};

const POLICE_NEXT: Record<PoliceStatus, PoliceStatus[]> = {
  not_started: ["packet_ready"],
  packet_ready: ["submitted", "not_started"],
  submitted: ["verified", "rejected"],
  verified: [],
  rejected: ["packet_ready"],
};

export function canMovePolice(from: PoliceStatus, to: PoliceStatus): boolean {
  return POLICE_NEXT[from].includes(to);
}

export function nextPoliceStatuses(from: PoliceStatus): PoliceStatus[] {
  return POLICE_NEXT[from];
}
