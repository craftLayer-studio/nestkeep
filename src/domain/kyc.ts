export const DOC_TYPES = ["aadhaar", "pan", "college_id", "employee_id", "passport", "driving_licence", "photo"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const DOC_LABELS: Record<DocType, string> = {
  aadhaar: "Aadhaar",
  pan: "PAN",
  college_id: "College ID",
  employee_id: "Employee ID",
  passport: "Passport",
  driving_licence: "Driving licence",
  photo: "Photo",
};

export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];
export const MAX_DOC_BYTES = 4 * 1024 * 1024;

/** Days an ID file is kept after the person moves out (police and legal needs), then deleted. */
export const KYC_RETENTION_DAYS = 180;
/** Days an ID file is kept from upload when the person never moves in. */
export const KYC_APPLICANT_DAYS = 365;

/** The file type from its first bytes. The type a browser declares is only a claim. */
function sniffMime(bytes: Uint8Array): AllowedMime | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  if (text(0, 5) === "%PDF-") return "application/pdf";
  return null;
}

/**
 * The type of a file that may be stored, or why it may not. Software cannot tell whether an Aadhaar
 * image is masked, so no Aadhaar file is accepted: staff look at the card, or the person gives another ID.
 */
export function checkDocumentFile(type: DocType, bytes: Uint8Array): { mime: AllowedMime } | { error: string } {
  if (type === "aadhaar") return { error: "Aadhaar files are not accepted. Check the card at the desk, or upload another ID." };
  if (bytes.length === 0) return { error: "The file is empty" };
  if (bytes.length > MAX_DOC_BYTES) return { error: "File must be under 4 MB" };
  const mime = sniffMime(bytes);
  return mime ? { mime } : { error: "File must be JPG, PNG, WebP or PDF" };
}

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
  if (clean.length < 4) return "ID number is too short";
  if (!/^[A-Z0-9/.]+$/.test(clean)) return "ID number can only have letters, digits, spaces, dots, slashes and dashes";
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
