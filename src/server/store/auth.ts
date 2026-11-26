import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { normalizeIndianPhone } from "@/domain";
import { sessionSecret } from "../config";
import type { Db } from "../db/client";
import { otpCodes, staffUsers } from "../db/schema";
import { badRequest, StoreError } from "../errors";
import { newId } from "../ids";

export type StaffUser = typeof staffUsers.$inferSelect;
export type Role = StaffUser["role"];

const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

const hashCode = (phone: string, code: string) => createHash("sha256").update(`${sessionSecret()}:${phone}:${code}`).digest("hex");

/**
 * Start phone + OTP sign-in. Returns the code only so the demo can show it on screen; a real SMS/
 * WhatsApp OTP adapter would send it instead. Unknown numbers get the same response shape.
 */
export async function requestOtp(db: Db, rawPhone: string, now = Date.now()): Promise<{ phone: string; code: string | null }> {
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone) throw badRequest("Enter a valid 10-digit Indian mobile number");
  const [staff] = await db.select().from(staffUsers).where(eq(staffUsers.phone, phone));
  if (!staff) return { phone, code: null };
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(otpCodes).values({ id: newId(), phone, codeHash: hashCode(phone, code), expiresAt: new Date(now + OTP_TTL_MS), createdAt: new Date(now) });
  return { phone, code };
}

export async function verifyOtp(db: Db, rawPhone: string, code: string, now = Date.now()): Promise<StaffUser> {
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone || !/^\d{6}$/.test(code)) throw badRequest("Enter the 6-digit code");
  const [otp] = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), isNull(otpCodes.consumedAt), gt(otpCodes.expiresAt, new Date(now))))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);
  if (!otp || otp.attempts >= MAX_ATTEMPTS) throw new StoreError(401, "Code expired. Ask for a new one.");
  const ok = timingSafeEqual(Buffer.from(otp.codeHash), Buffer.from(hashCode(phone, code)));
  if (!ok) {
    await db.update(otpCodes).set({ attempts: otp.attempts + 1 }).where(eq(otpCodes.id, otp.id));
    throw new StoreError(401, "Wrong code");
  }
  await db.update(otpCodes).set({ consumedAt: new Date(now) }).where(eq(otpCodes.id, otp.id));
  const [staff] = await db.select().from(staffUsers).where(eq(staffUsers.phone, phone));
  if (!staff) throw new StoreError(401, "Not a staff number");
  return staff;
}

export async function getStaff(db: Db, staffId: string): Promise<StaffUser | null> {
  const [s] = await db.select().from(staffUsers).where(eq(staffUsers.id, staffId));
  return s ?? null;
}

// ---- Signed session token (stateless, HMAC-SHA256) ----

export interface SessionPayload {
  uid: string;
  exp: number;
}

export const SESSION_TTL_MS = 7 * 86_400_000;

export function signSession(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySession(token: string | undefined, now = Date.now()): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (typeof p.uid !== "string" || typeof p.exp !== "number" || p.exp < now) return null;
    return p;
  } catch {
    return null;
  }
}
