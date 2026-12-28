import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq, like } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, istDate, KYC_APPLICANT_DAYS, KYC_RETENTION_DAYS } from "@/domain";
import { localEncryptedStore, setDocumentStore } from "./adapters/storage";
import { sessionSecret } from "./config";
import type { Db } from "./db/client";
import { createMemoryDb } from "./db/pglite";
import { consentRecords, orgs, otpCodes, outbox, payments, qrCodes, residentDocuments, residents, rooms, staffUsers, tenancies } from "./db/schema";
import { DEMO, resetDemo, seedDemo } from "./db/seed";
import { requestOtp, verifyOtp } from "./store/auth";
import { ownerDashboard } from "./store/dashboard";
import { addBed } from "./store/inventory";
import { listOutbox, outboxStats } from "./store/outbox";
import { ensureInvoices, monthLedger, recordPayment, runReminders, tenancyLedger } from "./store/rent";
import { addDocument, deleteDocument, deleteExpiredKycFiles, listDocuments, readDocumentFile, requestPortalLink, submitOnboarding } from "./store/residents";
import { giveNotice, moveIn, setDepositReceived, settleAndExit } from "./store/tenancy";
import { createTicket, updateTicket } from "./store/tickets";
import { checkOutVisitor, logVisitor } from "./store/visitors";

// 26 Nov 2026, 12:00 IST
const NOW = Date.parse("2026-11-26T06:30:00Z");
const TODAY = istDate(NOW);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("pixels")]);

// One seeded database for the file: starting Postgres per test is slow, and no test here reads another's rows.
let db: Db;
let orgId: string;
let filesDir: string;
let nextPhone = 9_700_000_000;

const phoneNumber = () => String(nextPhone++);
const storedFiles = () => (existsSync(filesDir) ? readdirSync(filesDir, { recursive: true }).filter((f) => String(f).endsWith(".bin")).length : 0);
const fulfilled = (results: PromiseSettledResult<unknown>[]) => results.filter((r) => r.status === "fulfilled").length;

async function qrToken(kind: "join" | "common" | "room", label: string) {
  const [row] = await db.select().from(qrCodes).where(and(eq(qrCodes.orgId, orgId), eq(qrCodes.kind, kind), like(qrCodes.label, `%${label}%`)));
  return row.token;
}

const form = (phone: string, name = "Test Kumar") => ({
  name,
  phone,
  email: "new@example.com",
  emergencyName: "Mom",
  emergencyPhone: "9876500000",
  acceptRules: true,
  consentService: true,
  consentMarketing: false,
});

async function applicant(name = "Test Kumar") {
  const phone = phoneNumber();
  await submitOnboarding(db, await qrToken("join", "Koramangala"), form(phone, name), NOW);
  return residentByPhone(phone);
}

async function residentByPhone(phone: string) {
  const [r] = await db.select().from(residents).where(and(eq(residents.orgId, orgId), eq(residents.phone, `+91${phone}`)));
  return r;
}

async function newBed() {
  const [room] = await db.select().from(rooms).where(and(eq(rooms.orgId, orgId), eq(rooms.number, "101")));
  return addBed(db, orgId, { roomId: room.id, label: "X", rent: 900_000, deposit: 1_800_000 });
}

async function stay(depositPaid?: number) {
  const r = await applicant();
  const bed = await newBed();
  const t = await moveIn(db, orgId, { residentId: r.id, bedId: bed.id, startDate: TODAY, depositPaid }, TODAY);
  return { r, t };
}

beforeAll(async () => {
  filesDir = mkdtempSync(path.join(tmpdir(), "nk-kyc-"));
  setDocumentStore(localEncryptedStore(filesDir));
  db = await createMemoryDb();
  ({ orgId } = await seedDemo(db, NOW));
});

describe("deposit", () => {
  it("records nothing as received unless staff say so, and shows the rest as due", async () => {
    const before = await ownerDashboard(db, orgId, TODAY, NOW);
    const { r, t } = await stay();
    expect(t.deposit).toBe(1_800_000);
    expect(t.depositPaid).toBe(0);
    const after = await ownerDashboard(db, orgId, TODAY, NOW);
    expect(after.depositsHeld).toBe(before.depositsHeld);
    expect(after.depositsDue).toBe(before.depositsDue + 1_800_000);
    const [msg] = await db.select().from(outbox).where(and(eq(outbox.residentId, r.id), eq(outbox.template, "move_in")));
    expect(msg.body).toContain("Deposit ₹18,000 agreed, ₹0 received, ₹18,000 due.");
  });

  it("records only the amount staff received and never more than agreed", async () => {
    const { t } = await stay(500_000);
    expect(t.depositPaid).toBe(500_000);
    await expect(stay(1_800_001)).rejects.toThrow(/more than the deposit agreed/);
    await expect(stay(-1)).rejects.toThrow(/cannot be negative/);
  });

  it("lets the owner update the received amount once per reading", async () => {
    const { t } = await stay();
    const tap = () => setDepositReceived(db, orgId, t.id, { received: 1_000_000, expected: 0 });
    const taps = await Promise.allSettled([tap(), tap()]);
    expect(fulfilled(taps)).toBe(1);
    const [row] = await db.select().from(tenancies).where(eq(tenancies.id, t.id));
    expect(row.depositPaid).toBe(1_000_000);
    await expect(setDepositReceived(db, orgId, t.id, { received: 1_900_000, expected: 1_000_000 })).rejects.toThrow(/more than the deposit agreed/);
    await expect(setDepositReceived(db, "org-other", t.id, { received: 0, expected: 1_000_000 })).rejects.toThrow(/not found/);
  });

  it("refunds nothing at exit when no deposit came in", async () => {
    const { t } = await stay();
    const { settlement } = await settleAndExit(db, orgId, t.id, { deductions: [] }, TODAY, NOW);
    expect(settlement.refund).toBe(0);
    expect(settlement.stillOwed).toBe(900_000);
    await expect(setDepositReceived(db, orgId, t.id, { received: 100, expected: 0 })).rejects.toThrow(/ended/);
  });
});

describe("two taps at once", () => {
  it("gives a bed to one person, and one bed to a person", async () => {
    const [a, b, c] = [await applicant("A"), await applicant("B"), await applicant("C")];
    const [bed1, bed2, bed3] = [await newBed(), await newBed(), await newBed()];
    const into = (residentId: string, bedId: string) => moveIn(db, orgId, { residentId, bedId, startDate: TODAY }, TODAY);
    expect(fulfilled(await Promise.allSettled([into(a.id, bed1.id), into(b.id, bed1.id)]))).toBe(1);
    expect(fulfilled(await Promise.allSettled([into(c.id, bed2.id), into(c.id, bed3.id)]))).toBe(1);
    expect(await db.select().from(tenancies).where(eq(tenancies.residentId, c.id))).toHaveLength(1);
  });

  it("takes a payment once, full or part", async () => {
    const { t } = await stay();
    const [row] = await tenancyLedger(db, orgId, t.id, TODAY);
    const pay = (amount: number, expectedBalance: number) =>
      recordPayment(db, orgId, { invoiceId: row.invoice.id, amount, expectedBalance, mode: "cash", paidOn: TODAY, recordedBy: "t" }, TODAY);
    expect(fulfilled(await Promise.allSettled([pay(100_000, 900_000), pay(100_000, 900_000)]))).toBe(1);
    expect(fulfilled(await Promise.allSettled([pay(800_000, 800_000), pay(800_000, 800_000)]))).toBe(1);
    const paid = await db.select().from(payments).where(eq(payments.invoiceId, row.invoice.id));
    expect(paid.map((p) => p.amount).sort()).toEqual([100_000, 800_000]);
  });

  it("settles a stay once and never counts a payment made at the same moment twice", async () => {
    const { t } = await stay(1_800_000);
    const [row] = await tenancyLedger(db, orgId, t.id, TODAY);
    const settle = () => settleAndExit(db, orgId, t.id, { deductions: [] }, TODAY, NOW);
    const cash = () => recordPayment(db, orgId, { invoiceId: row.invoice.id, amount: 900_000, mode: "cash", paidOn: TODAY, recordedBy: "t" }, TODAY);
    const [first, second] = await Promise.allSettled([settle(), settle(), cash()]);
    expect(fulfilled([first, second])).toBe(1);
    const [after] = await tenancyLedger(db, orgId, t.id, TODAY);
    expect(after.view.paid).toBe(900_000);
  });

  it("records notice, a visitor's exit and a fixed complaint once", async () => {
    const { r, t } = await stay();
    expect(fulfilled(await Promise.allSettled([giveNotice(db, orgId, t.id, TODAY), giveNotice(db, orgId, t.id, TODAY)]))).toBe(1);

    const v = await logVisitor(db, await qrToken("common", "Koramangala (Boys): main gate"), { name: "Ravi", phone: "9845011111", purpose: "Friend", hostRoom: "101", acceptNotice: true }, NOW);
    expect(fulfilled(await Promise.allSettled([checkOutVisitor(db, orgId, v.id, NOW), checkOutVisitor(db, orgId, v.id, NOW)]))).toBe(1);

    const ticket = await createTicket(db, await qrToken("room", "101"), { category: "water", description: "No water", name: r.name, phone: r.phone }, NOW);
    await Promise.allSettled([updateTicket(db, orgId, ticket.id, { status: "resolved" }), updateTicket(db, orgId, ticket.id, { status: "resolved" })]);
    const told = await db.select().from(outbox).where(and(eq(outbox.residentId, r.id), eq(outbox.template, "ticket_resolved")));
    expect(told).toHaveLength(1);
  });

  it("prepares a reminder stage once when the job runs twice at the same time", async () => {
    const reminders = async () => (await db.select().from(outbox).where(like(outbox.dedupeKey, "rem:%"))).length;
    await stay();
    const before = await reminders();
    const runs = await Promise.all([runReminders(db, orgId, TODAY), runReminders(db, orgId, TODAY)]);
    const added = runs[0].prepared + runs[1].prepared;
    expect(added).toBeGreaterThan(0);
    expect(await reminders()).toBe(before + added);
  });
});

describe("KYC files", () => {
  it("refuses any Aadhaar file and keeps only the last four digits of the number", async () => {
    const r = await applicant();
    const before = storedFiles();
    await expect(addDocument(db, orgId, r.id, { docType: "aadhaar", idNumber: "1234 5678 9012", file: PNG }, NOW)).rejects.toThrow(/Aadhaar files are not accepted/);
    expect(storedFiles()).toBe(before);
    expect(await listDocuments(db, orgId, r.id)).toHaveLength(0);
    const doc = await addDocument(db, orgId, r.id, { docType: "aadhaar", idNumber: "1234 5678 9012" }, NOW);
    expect(doc).toMatchObject({ maskedNumber: "XXXX XXXX 9012", fileRef: null });
  });

  it("still reads an Aadhaar file saved before the rule, and the owner can delete it", async () => {
    const r = await applicant();
    const fileRef = await localEncryptedStore(filesDir).put(orgId, PNG);
    await db.insert(residentDocuments).values({ id: "old-aadhaar", orgId, residentId: r.id, docType: "aadhaar", maskedNumber: "XXXX XXXX 9012", fileRef, mime: "image/png", sizeBytes: PNG.length });
    expect((await readDocumentFile(db, orgId, "old-aadhaar")).data.equals(PNG)).toBe(true);
    await expect(deleteDocument(db, "org-other", "old-aadhaar")).rejects.toThrow(/not found/);
    const before = storedFiles();
    await deleteDocument(db, orgId, "old-aadhaar");
    expect(storedFiles()).toBe(before - 1);
    await expect(readDocumentFile(db, orgId, "old-aadhaar")).rejects.toThrow(/not found/);
  });

  it("checks what the file really is before storing it", async () => {
    const r = await applicant();
    const before = storedFiles();
    const add = (file: Buffer, docType = "pan") => addDocument(db, orgId, r.id, { docType, file }, NOW);
    await expect(add(Buffer.from("<script>alert(1)</script>"))).rejects.toThrow(/JPG, PNG, WebP or PDF/);
    await expect(add(Buffer.alloc(0))).rejects.toThrow(/empty/);
    await expect(add(Buffer.concat([PNG, Buffer.alloc(4 * 1024 * 1024)]))).rejects.toThrow(/4 MB/);
    await expect(add(PNG, "library_card")).rejects.toThrow(/Unknown document type/);
    expect(storedFiles()).toBe(before);
    const doc = await add(PNG);
    expect(doc).toMatchObject({ mime: "image/png", sizeBytes: PNG.length });
  });

  it("deletes the file of an applicant who never moved in after a year", async () => {
    const r = await applicant();
    const doc = await addDocument(db, orgId, r.id, { docType: "pan", file: PNG }, NOW);
    await deleteExpiredKycFiles(db, orgId, addDays(TODAY, KYC_APPLICANT_DAYS));
    expect((await readDocumentFile(db, orgId, doc.id)).data.equals(PNG)).toBe(true);
    await deleteExpiredKycFiles(db, orgId, addDays(TODAY, KYC_APPLICANT_DAYS + 1));
    await expect(readDocumentFile(db, orgId, doc.id)).rejects.toThrow(/not found/);
  });

  it("deletes files after the promised time, but not while the person stays", async () => {
    const { r, t } = await stay(1_800_000);
    const doc = await addDocument(db, orgId, r.id, { docType: "pan", idNumber: "ABCDE1234F", file: PNG }, NOW);
    await deleteExpiredKycFiles(db, orgId, addDays(TODAY, 800));
    expect((await readDocumentFile(db, orgId, doc.id)).data.equals(PNG)).toBe(true);

    await settleAndExit(db, orgId, t.id, { deductions: [] }, TODAY, NOW);
    const lastDay = addDays(TODAY, KYC_RETENTION_DAYS);
    await deleteExpiredKycFiles(db, orgId, lastDay);
    expect((await readDocumentFile(db, orgId, doc.id)).data.equals(PNG)).toBe(true);

    const files = storedFiles();
    const moneyBefore = await tenancyLedger(db, orgId, t.id, TODAY);
    expect(await deleteExpiredKycFiles(db, "org-other", addDays(lastDay, 1))).toEqual({ deleted: 0, failed: 0 });
    expect(await deleteExpiredKycFiles(db, orgId, addDays(lastDay, 1))).toEqual({ deleted: 1, failed: 0 });
    expect(storedFiles()).toBe(files - 1);
    await expect(readDocumentFile(db, orgId, doc.id)).rejects.toThrow(/not found/);
    const [kept] = await listDocuments(db, orgId, r.id);
    expect(kept).toMatchObject({ fileRef: null, sizeBytes: null, maskedNumber: "XXXXXX234F" });
    expect(await tenancyLedger(db, orgId, t.id, TODAY)).toEqual(moneyBefore);
    expect(await db.select().from(tenancies).where(eq(tenancies.id, t.id))).toHaveLength(1);
  });
});

describe("public forms and a phone number that is already saved", () => {
  it("changes no saved detail or consent and returns no link", async () => {
    const saved = await applicant("Real Name");
    const phone = saved.phone.slice(3);
    const res = await submitOnboarding(db, await qrToken("join", "HSR"), { ...form(phone, "Someone Else"), email: "other@example.com", consentService: false, consentMarketing: true }, NOW);
    expect(res).toEqual({ propertyName: "Demo Nest HSR (Girls)", demoPortalToken: null });
    expect(await residentByPhone(phone)).toEqual(saved);
    expect(await db.select().from(consentRecords).where(eq(consentRecords.residentId, saved.id))).toHaveLength(2);
  });

  it("answers the same for a current resident", async () => {
    const [rahul] = await db.select().from(residents).where(and(eq(residents.orgId, orgId), eq(residents.name, "Rahul Verma")));
    const res = await submitOnboarding(db, await qrToken("join", "Koramangala"), form(rahul.phone.slice(3), "Someone Else"), NOW);
    expect(res.demoPortalToken).toBeNull();
    expect(await residentByPhone(rahul.phone.slice(3))).toEqual(rahul);
  });

  it("puts a past resident back in the applicant list with their own details", async () => {
    const { r, t } = await stay();
    await settleAndExit(db, orgId, t.id, { deductions: [] }, TODAY, NOW);
    await submitOnboarding(db, await qrToken("join", "Koramangala"), form(r.phone.slice(3), "Someone Else"), NOW);
    expect(await residentByPhone(r.phone.slice(3))).toEqual({ ...r, status: "applicant" });
  });

  it("creates one record when the form is submitted twice at once", async () => {
    const phone = phoneNumber();
    const token = await qrToken("join", "Koramangala");
    const results = await Promise.all([submitOnboarding(db, token, form(phone), NOW), submitOnboarding(db, token, form(phone), NOW)]);
    expect(results.filter((x) => x.demoPortalToken)).toHaveLength(1);
  });
});

describe("messages are prepared, not sent", () => {
  it("never stores a new message as sent and counts older rows as prepared", async () => {
    const r = await applicant();
    await requestPortalLink(db, await qrToken("room", "101"), r.phone);
    const [latest] = await listOutbox(db, orgId, 1);
    expect(latest.m).toMatchObject({ template: "portal_link", status: "prepared" });
    const since = new Date(0);
    const before = await outboxStats(db, orgId, since);
    await db.insert(outbox).values({ id: "old-row", orgId, channel: "whatsapp", toPhone: r.phone, kind: "service", template: "receipt", body: "Old row", status: "sent" });
    expect((await outboxStats(db, orgId, since)).servicePrepared).toBe(before.servicePrepared + 1);
  });

  it("promises no reply handling", async () => {
    const { r } = await stay();
    const ticket = await createTicket(db, await qrToken("room", "101"), { category: "wifi", description: "No Wi-Fi", name: r.name, phone: r.phone }, NOW);
    await updateTicket(db, orgId, ticket.id, { status: "resolved" });
    const bodies = (await listOutbox(db, orgId, 500)).map((x) => x.m.body);
    expect(bodies.filter((b) => /\breply\b/i.test(b))).toEqual([]);
  });
});

describe("sign-in codes", () => {
  const REAL = "+919900033333";

  // The code of a real business is never returned, so these tests plant codes they know.
  async function plant(code: string, createdAt: number) {
    const codeHash = createHash("sha256").update(`${sessionSecret()}:${REAL}:${code}`).digest("hex");
    await db.insert(otpCodes).values({ id: `otp-${code}`, phone: REAL, codeHash, expiresAt: new Date(createdAt + 300_000), createdAt: new Date(createdAt) });
  }
  const attempts = async (id: string) => (await db.select().from(otpCodes).where(eq(otpCodes.id, id)))[0].attempts;

  beforeAll(async () => {
    await db.insert(orgs).values({ id: "org-real", name: "Real PG", upiVpa: "real@okbank", payeeName: "Real" });
    await db.insert(staffUsers).values({ id: "real-owner", orgId: "org-real", name: "Real Owner", phone: REAL, role: "owner" });
  });
  beforeEach(async () => {
    await db.delete(otpCodes).where(eq(otpCodes.phone, REAL));
  });

  it("shows the code only for the demo business", async () => {
    expect((await requestOtp(db, DEMO.owner.phone, NOW)).code).toMatch(/^\d{6}$/);
    expect((await requestOtp(db, REAL, NOW)).code).toBeNull();
  });

  it("lets several visitors use the shared demo number at once", async () => {
    const first = await requestOtp(db, DEMO.warden.phone, NOW);
    const second = await requestOtp(db, DEMO.warden.phone, NOW + 1000);
    expect((await verifyOtp(db, DEMO.warden.phone, first.code!, NOW + 2000)).role).toBe("warden");
    expect((await verifyOtp(db, DEMO.warden.phone, second.code!, NOW + 2000)).role).toBe("warden");
  });

  it("accepts only the newest code of a real business", async () => {
    await plant("111111", NOW);
    await plant("222222", NOW + 1000);
    await expect(verifyOtp(db, REAL, "111111", NOW + 2000)).rejects.toThrow(/Wrong/);
    expect((await verifyOtp(db, REAL, "222222", NOW + 2000)).id).toBe("real-owner");
    await expect(verifyOtp(db, REAL, "111111", NOW + 3000)).rejects.toThrow(/expired/);
  });

  it("counts every guess, even when many arrive together", async () => {
    await plant("333333", NOW);
    const guesses = await Promise.allSettled(Array.from({ length: 8 }, () => verifyOtp(db, REAL, "999999", NOW + 1000)));
    expect(fulfilled(guesses)).toBe(0);
    expect(await attempts("otp-333333")).toBe(5);
    await expect(verifyOtp(db, REAL, "333333", NOW + 1000)).rejects.toThrow(/expired/);
  });
});

describe("demo reset", () => {
  it("removes the KYC files of the old demo business", async () => {
    const fresh = await createMemoryDb();
    const seeded = await seedDemo(fresh, NOW);
    const [r] = await fresh.select().from(residents).where(eq(residents.orgId, seeded.orgId));
    await addDocument(fresh, seeded.orgId, r.id, { docType: "pan", file: PNG }, NOW);
    const before = storedFiles();
    const again = await resetDemo(fresh, NOW);
    expect(storedFiles()).toBe(before - 1);
    expect(await ensureInvoices(fresh, again.orgId, "2026-11")).toBe(0);
    expect((await monthLedger(fresh, again.orgId, "2026-11", TODAY)).length).toBeGreaterThan(0);
  });
});
