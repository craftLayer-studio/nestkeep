/** Indian mobile numbers, normalised to E.164 (+91XXXXXXXXXX). */
const MOBILE_RE = /^[6-9]\d{9}$/;

export function normalizeIndianPhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, "");
  let local = digits;
  if (local.startsWith("+91")) local = local.slice(3);
  else if (local.startsWith("0091")) local = local.slice(4);
  else if (local.length === 12 && local.startsWith("91")) local = local.slice(2);
  else if (local.length === 11 && local.startsWith("0")) local = local.slice(1);
  return MOBILE_RE.test(local) ? `+91${local}` : null;
}

/** "+919845012345" -> "+91 98450 12345" */
export function formatPhone(e164: string): string {
  if (!/^\+91\d{10}$/.test(e164)) return e164;
  return `+91 ${e164.slice(3, 8)} ${e164.slice(8)}`;
}

/** wa.me click-to-chat link (free, opens WhatsApp with a prefilled message). */
export function waMeLink(e164: string, text: string): string {
  return `https://wa.me/${e164.replace("+", "")}?text=${encodeURIComponent(text)}`;
}
