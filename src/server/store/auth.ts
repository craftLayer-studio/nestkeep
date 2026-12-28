import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { normalizeIndianPhone } from "@/domain";
import { isDemoMode, sessionSecret } from "../config";
import type { Db } from "../db/client";
import { orgs, otpCodes, staffUsers } from "../db/schema";
import { badRequest, StoreError } from "../errors";
import { newId } from "../ids";

export type StaffUser = typeof staffUsers.$inferSelect;
export type Role = StaffUser["role"];

const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

const hashCode = (phone: string, code: string) => createHash("sha256").update(`${sessionSecret()}:${phone}:${code}`).digest("hex");

/** The staff member with this phone, and whether their codes are public (the demo business shows them on screen). */
async function staffByPhone(db: Db, phone: string) {
  const [row] = await db.select({ staff: staffUsers, isDemo: orgs.isDemo }).from(staffUsers).innerJoin(orgs, eq(orgs.id, staffUsers.orgId)).where(eq(staffUsers.phone, phone));
  return row ? { staff: row.staff, isCodePublic: row.isDemo && isDemoMode() } : null;
}

/**
 * Start phone + OTP sign-in. Returns the code only for the demo business, whose sign-in page shows it. A real
 * SMS/WhatsApp OTP adapter would send it instead; none is connected, so nobody else gets a code.
 */
export async function requestOtp(db: Db, rawPhone: string, now = Date.now()): Promise<{ phone: string; code: string | null }> {
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone) throw badRequest("Enter a valid 10-digit Indian mobile number");
  const found = await staffByPhone(db, phone);
  if (!found) return { phone, code: null };
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(otpCodes).values({ id: newId(), phone, codeHash: hashCode(phone, code), expiresAt: new Date(now + OTP_TTL_MS), createdAt: new Date(now) });
  return { phone, code: found.isCodePublic ? code : null };
}

const expired = () => new StoreError(401, "Code expired. Ask for a new one.");
const wrongCode = () => new StoreError(401, "Wrong code");

/** Demo numbers are shared by every visitor, so any unused code still works and one visitor cannot lock out another. */
async function takeDemoCode(db: Db, phone: string, code: string, now: number) {
  const usable = and(eq(otpCodes.phone, phone), isNull(otpCodes.consumedAt), gt(otpCodes.expiresAt, new Date(now)));
  const taken = await db.update(otpCodes).set({ consumedAt: new Date(now) }).where(and(usable, eq(otpCodes.codeHash, hashCode(phone, code)))).returning({ id: otpCodes.id });
  if (taken.length) return;
  const [other] = await db.select({ id: otpCodes.id }).from(otpCodes).where(usable).limit(1);
  throw other ? wrongCode() : expired();
}

/** Only the newest code counts, and the guess is counted before it is compared so parallel guesses cannot share one. */
async function takeNewestCode(db: Db, phone: string, code: string, now: number) {
  const [newest] = await db.select({ id: otpCodes.id }).from(otpCodes).where(eq(otpCodes.phone, phone)).orderBy(desc(otpCodes.createdAt)).limit(1);
  if (!newest) throw expired();
  const unused = and(eq(otpCodes.id, newest.id), isNull(otpCodes.consumedAt), gt(otpCodes.expiresAt, new Date(now)));
  const [guess] = await db
    .update(otpCodes)
    .set({ attempts: sql`${otpCodes.attempts} + 1` })
    .where(and(unused, lt(otpCodes.attempts, MAX_ATTEMPTS)))
    .returning({ codeHash: otpCodes.codeHash });
  if (!guess) throw expired();
  if (!timingSafeEqual(Buffer.from(guess.codeHash), Buffer.from(hashCode(phone, code)))) throw wrongCode();
  const taken = await db.update(otpCodes).set({ consumedAt: new Date(now) }).where(unused).returning({ id: otpCodes.id });
  if (!taken.length) throw expired();
}

export async function verifyOtp(db: Db, rawPhone: string, code: string, now = Date.now()): Promise<StaffUser> {
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone || !/^\d{6}$/.test(code)) throw badRequest("Enter the 6-digit code");
  const found = await staffByPhone(db, phone);
  if (!found) throw expired();
  await (found.isCodePublic ? takeDemoCode : takeNewestCode)(db, phone, code, now);
  return found.staff;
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
