import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { istDate } from "@/domain";
import { localEncryptedStore, setDocumentStore } from "./adapters/storage";
import { type Db } from "./db/client";
import { createMemoryDb } from "./db/pglite";
import { orgs, outbox, qrCodes, residents, staffUsers } from "./db/schema";
import { DEMO, seedDemo } from "./db/seed";
import { requestOtp, signSession, verifyOtp, verifySession } from "./store/auth";
import { ownerDashboard, sendOwnerDigest } from "./store/dashboard";
import { addBed, addProperty, addRoom, bedBoard, boardSummary } from "./store/inventory";
import { kitchenCounts, setOptOut } from "./store/meals";
import { listOutbox, sendOffer } from "./store/outbox";
import { residentPortal } from "./store/portal";
import { ensureInvoices, monthLedger, recordPayment, runReminders, setLateFeeWaived } from "./store/rent";
import { addDocument, readDocumentFile, requestPortalLink, setConsent, setPoliceStatus, submitOnboarding } from "./store/residents";
import { giveNotice, moveIn, settleAndExit } from "./store/tenancy";
import { createTicket, listTickets, updateTicket } from "./store/tickets";
import { checkOutVisitor, listVisitors, logVisitor } from "./store/visitors";

// 26 Nov 2026, 12:00 IST
const NOW = Date.parse("2026-11-26T06:30:00Z");
const TODAY = istDate(NOW);

let db: Db;
let orgId: string;

async function qr(kind: "join" | "common" | "room", label?: string) {
  const rows = await db.select().from(qrCodes).where(and(eq(qrCodes.orgId, orgId), eq(qrCodes.kind, kind)));
  return (label ? rows.find((r) => r.label.includes(label)) : rows[0])!;
}

beforeEach(async () => {
  setDocumentStore(localEncryptedStore(mkdtempSync(path.join(tmpdir(), "nk-kyc-"))));
  db = await createMemoryDb();
  ({ orgId } = await seedDemo(db, NOW));
});

describe("seed and bed board", () => {
  it("derives every bed status", async () => {
    const board = await bedBoard(db, orgId, TODAY);
    const s = boardSummary(board);
    expect(s.total).toBe(21);
    expect(s.counts.blocked).toBe(1);
    expect(s.counts.notice).toBe(2);
    expect(s.counts.reserved).toBe(1);
    expect(s.counts.vacant).toBe(4);
    expect(s.counts.occupied).toBe(13);
  });

  it("adds rooms and beds with a room QR", async () => {
    const p = await addProperty(db, orgId, { name: "Test PG", address: "1 MG Road", city: "Pune", genderPolicy: "mixed", foodIncluded: false });
    const room = await addRoom(db, orgId, { propertyId: p.id, number: "1", floor: 0 });
    await addBed(db, orgId, { roomId: room.id, label: "A", rent: 800000, deposit: 1600000 });
    await expect(addRoom(db, orgId, { propertyId: p.id, number: "1", floor: 0 })).rejects.toThrow(/already exists/);
    const qrs = await db.select().from(qrCodes).where(eq(qrCodes.propertyId, p.id));
    expect(qrs.map((q) => q.kind).sort()).toEqual(["common", "join", "room"]);
  });
});

describe("onboarding, KYC and move-in", () => {
  it("captures consent separately and moves the applicant into a bed", async () => {
    const join = await qr("join", "Koramangala");
    const res = await submitOnboarding(
      db,
      join.token,
      { name: "Test Kumar", phone: "98765 43210", emergencyName: "Mom", emergencyPhone: "9876500000", acceptRules: true, consentService: true, consentMarketing: false },
      NOW,
    );
    const [r] = await db.select().from(residents).where(eq(residents.id, res.id));
    expect(r.phone).toBe("+919876543210");
    expect(r.status).toBe("applicant");
    expect(r.consentMarketing).toBe(false);

    const doc = await addDocument(db, orgId, r.id, { docType: "aadhaar", idNumber: "1234 5678 9012", file: { data: Buffer.from("fake-image"), mime: "image/png" } }, NOW);
    expect(doc.maskedNumber).toBe("XXXX XXXX 9012");
    const file = await readDocumentFile(db, orgId, doc.id);
    expect(file.data.toString()).toBe("fake-image");
    await expect(addDocument(db, orgId, r.id, { docType: "aadhaar", file: { data: Buffer.from("x"), mime: "text/html" } })).rejects.toThrow(/JPG/);

    await setPoliceStatus(db, orgId, r.id, "packet_ready", undefined, NOW);
    await expect(setPoliceStatus(db, orgId, r.id, "submitted", "", NOW)).rejects.toThrow(/reference/);
    const ps = await setPoliceStatus(db, orgId, r.id, "submitted", "KSP-123", NOW);
    expect(ps.policeStatus).toBe("submitted");

    const board = await bedBoard(db, orgId, TODAY);
    const vacant = board[0].rooms.flatMap((room) => room.beds).find((b) => b.status === "vacant")!;
    await moveIn(db, orgId, { residentId: r.id, bedId: vacant.id, startDate: TODAY }, TODAY);
    await expect(moveIn(db, orgId, { residentId: r.id, bedId: vacant.id, startDate: TODAY }, TODAY)).rejects.toThrow();
    const after = await bedBoard(db, orgId, TODAY);
    expect(after[0].rooms.flatMap((room) => room.beds).find((b) => b.id === vacant.id)!.status).toBe("occupied");
    const ledger = await monthLedger(db, orgId, "2026-11", TODAY);
    const inv = ledger.find((l) => l.resident.id === r.id)!;
    expect(inv.invoice.dueDate).toBe(TODAY);
    expect(inv.view.status).toBe("due");
  });

  it("rejects bad phones and missing rule acceptance", async () => {
    const join = await qr("join");
    const base = { name: "X", phone: "12345", emergencyName: "Y", emergencyPhone: "9876500000", acceptRules: true, consentService: false, consentMarketing: false };
    await expect(submitOnboarding(db, join.token, base)).rejects.toThrow(/mobile/);
    await expect(submitOnboarding(db, join.token, { ...base, phone: "9876543210", acceptRules: false })).rejects.toThrow(/rules/);
    await expect(submitOnboarding(db, "not-a-real-token-xyz", base)).rejects.toThrow(/not found/);
  });
});

describe("rent ledger", () => {
  it("records partial payments against the server balance and sends a receipt", async () => {
    const ledger = await monthLedger(db, orgId, "2026-11", TODAY);
    const unpaid = ledger.find((l) => l.resident.name === "Mohammed Faizan")!;
    expect(unpaid.view.status).toBe("overdue");
    expect(unpaid.view.lateFee).toBe(95000); // 21 days late, 2 grace days, ₹50 a day
    expect(unpaid.payLink).toMatch(/^upi:\/\/pay\?pa=demo\.nestliving%40okdemo/);
    await expect(recordPayment(db, orgId, { invoiceId: unpaid.invoice.id, amount: unpaid.view.balance + 1, mode: "cash", paidOn: TODAY, recordedBy: "t" }, TODAY)).rejects.toThrow(/more than/);
    const after = await recordPayment(db, orgId, { invoiceId: unpaid.invoice.id, amount: 300000, mode: "cash", paidOn: TODAY, recordedBy: "t" }, TODAY);
    expect(after.view.paid).toBe(300000);
    expect(after.view.balance).toBe(unpaid.view.balance - 300000);
    const msgs = await listOutbox(db, orgId);
    expect(msgs[0].m.template).toBe("receipt");

    await setLateFeeWaived(db, orgId, unpaid.invoice.id, true);
    const waived = (await monthLedger(db, orgId, "2026-11", TODAY)).find((l) => l.invoice.id === unpaid.invoice.id)!;
    expect(waived.view.lateFee).toBe(0);
  });

  it("sends each reminder stage once", async () => {
    const first = await runReminders(db, orgId, TODAY);
    const second = await runReminders(db, orgId, TODAY);
    expect(second.sent).toBe(0);
    expect(first.sent + first.alreadySent).toBe(second.alreadySent);
  });

  it("does not duplicate invoices", async () => {
    const before = (await monthLedger(db, orgId, "2026-11", TODAY)).length;
    expect(await ensureInvoices(db, orgId, "2026-11")).toBe(0);
    expect((await monthLedger(db, orgId, "2026-11", TODAY)).length).toBe(before);
  });
});

describe("consent", () => {
  it("sends marketing only to opted-in residents and honours opt-out", async () => {
    const res = await sendOffer(db, orgId, "Diwali dinner on Saturday, all welcome!");
    const active = await db.select().from(residents).where(and(eq(residents.orgId, orgId), eq(residents.status, "active")));
    expect(res.sent).toBe(active.filter((r) => r.consentMarketing).length);
    expect(res.skipped).toBe(active.filter((r) => !r.consentMarketing).length);
    const skipped = await db.select().from(outbox).where(and(eq(outbox.orgId, orgId), eq(outbox.status, "skipped")));
    expect(skipped.every((m) => m.reason?.includes("consent"))).toBe(true);

    const rahul = active.find((r) => r.name === "Rahul Verma")!;
    await setConsent(db, rahul, "marketing", false, "resident_portal");
    const res2 = await sendOffer(db, orgId, "Another offer for everyone");
    expect(res2.sent).toBe(res.sent - 1);
  });

  it("sends the portal link without revealing unknown numbers", async () => {
    const room = await qr("room");
    await expect(requestPortalLink(db, room.token, "9000000000")).resolves.toEqual({ ok: true });
    await requestPortalLink(db, room.token, "9811100001");
    const msgs = await listOutbox(db, orgId, 1);
    expect(msgs[0].m.template).toBe("portal_link");
  });
});

describe("tickets, meals, visitors", () => {
  it("runs the complaint loop", async () => {
    const room = await qr("room");
    const t = await createTicket(db, room.token, { category: "plumbing", description: "Tap leaking", name: "Rahul", phone: "9811100001" }, NOW);
    await expect(updateTicket(db, orgId, t.id, { status: "closed" })).rejects.toThrow(/Cannot move/);
    await updateTicket(db, orgId, t.id, { status: "in_progress", assignee: "Plumber" });
    await updateTicket(db, orgId, t.id, { status: "resolved" });
    const all = await listTickets(db, orgId);
    expect(all.find((x) => x.t.id === t.id)!.t.status).toBe("resolved");
    const msgs = await listOutbox(db, orgId, 1);
    expect(msgs[0].m.template).toBe("ticket_resolved");
  });

  it("counts meals after opt-outs and enforces the cut-off", async () => {
    const [r] = await db.select().from(residents).where(and(eq(residents.orgId, orgId), eq(residents.name, "Aditya Kulkarni")));
    const before = await kitchenCounts(db, orgId, r.propertyId, TODAY);
    const dinner = before.find((c) => c.meal === "dinner")!;
    await setOptOut(db, r, { date: TODAY, meal: "dinner", skip: true }, NOW);
    const after = (await kitchenCounts(db, orgId, r.propertyId, TODAY)).find((c) => c.meal === "dinner")!;
    expect(after.cooking).toBe(dinner.cooking - 1);
    await expect(setOptOut(db, r, { date: TODAY, meal: "lunch", skip: true }, NOW)).rejects.toThrow(/close at 9:00 am/);
  });

  it("logs and checks out visitors", async () => {
    const gate = await qr("common", "Koramangala (Boys): main gate");
    const v = await logVisitor(db, gate.token, { name: "Ravi", phone: "9845011111", purpose: "Friend", hostRoom: "101", acceptNotice: true }, NOW);
    await expect(logVisitor(db, gate.token, { name: "Ravi", phone: "9845011111", purpose: "Friend", hostRoom: "999", acceptNotice: true }, NOW)).rejects.toThrow(/not found/);
    await checkOutVisitor(db, orgId, v.id, NOW);
    const list = await listVisitors(db, orgId, TODAY);
    expect(list.find((x) => x.v.id === v.id)!.v.outAt).not.toBeNull();
  });
});

describe("notice and deposit", () => {
  it("gives notice and settles the deposit against dues", async () => {
    const ledger = await monthLedger(db, orgId, "2026-11", TODAY);
    const row = ledger.find((l) => l.resident.name === "Mohammed Faizan")!;
    const tenancyId = row.invoice.tenancyId;
    const t = await giveNotice(db, orgId, tenancyId, TODAY);
    expect(t.expectedExit).toBe("2026-12-26");
    const { settlement } = await settleAndExit(db, orgId, tenancyId, { deductions: [{ label: "Cleaning", amount: 50000 }] }, TODAY, NOW);
    expect(settlement.unpaidDues).toBe(row.view.balance);
    expect(settlement.refund).toBe(settlement.deposit - row.view.balance - 50000);
    const after = (await monthLedger(db, orgId, "2026-11", TODAY)).find((l) => l.invoice.id === row.invoice.id)!;
    expect(after.view.balance).toBe(0);
    const [r] = await db.select().from(residents).where(eq(residents.id, row.resident.id));
    expect(r.status).toBe("exited");
  });
});

describe("dashboard, portal and multi-tenancy", () => {
  it("summarises the business", async () => {
    const d = await ownerDashboard(db, orgId, TODAY, NOW);
    expect(d.occupancy.total).toBe(21);
    expect(d.collection.billed).toBeGreaterThan(d.collection.collected);
    expect(d.defaulters.length).toBeGreaterThan(0);
    expect(d.openTickets).toBe(3);
    expect(d.notices.length).toBe(2);
    expect(d.applicants).toBe(2);
  });

  it("sends the owner a daily digest once a day", async () => {
    const { body } = await sendOwnerDigest(db, orgId, TODAY, NOW);
    expect(body).toContain("Rent Nov 2026");
    await sendOwnerDigest(db, orgId, TODAY, NOW);
    const digests = (await listOutbox(db, orgId)).filter((m) => m.m.template === "owner_digest");
    expect(digests).toHaveLength(1);
  });

  it("shows a resident only their own data", async () => {
    const [r] = await db.select().from(residents).where(and(eq(residents.orgId, orgId), eq(residents.name, "Vikram Singh")));
    const portal = await residentPortal(db, r.portalToken, NOW);
    expect(portal!.invoices.every((i) => i.resident.id === r.id)).toBe(true);
    expect(portal!.invoices.some((i) => i.view.status === "overdue")).toBe(true);
    expect(await residentPortal(db, "bogus-token-123456", NOW)).toBeNull();
  });

  it("keeps a second business's data separate", async () => {
    const otherOrg = "org-other";
    await db.insert(orgs).values({ id: otherOrg, name: "Other PG", upiVpa: "other@okbank", payeeName: "Other" });
    const p = await addProperty(db, otherOrg, { name: "Other House", address: "x", city: "Pune", genderPolicy: "mixed", foodIncluded: true });
    expect((await bedBoard(db, otherOrg, TODAY)).map((x) => x.id)).toEqual([p.id]);
    expect((await listTickets(db, otherOrg)).length).toBe(0);
    const [someResident] = await db.select().from(residents).where(eq(residents.orgId, orgId));
    await expect(setPoliceStatus(db, otherOrg, someResident.id, "packet_ready", undefined)).rejects.toThrow(/not found/);
  });
});

describe("auth", () => {
  it("signs in staff with phone + OTP", async () => {
    const { code } = await requestOtp(db, DEMO.owner.phone, NOW);
    expect(code).toMatch(/^\d{6}$/);
    await expect(verifyOtp(db, DEMO.owner.phone, code === "000000" ? "111111" : "000000", NOW)).rejects.toThrow(/Wrong/);
    const staff = await verifyOtp(db, DEMO.owner.phone, code!, NOW);
    expect(staff.role).toBe("owner");
    await expect(verifyOtp(db, DEMO.owner.phone, code!, NOW)).rejects.toThrow(/expired/);
    expect((await requestOtp(db, "9000000001", NOW)).code).toBeNull();
    const [w] = await db.select().from(staffUsers).where(eq(staffUsers.phone, DEMO.warden.phone));
    expect(w.role).toBe("warden");
  });

  it("rejects tampered or expired session tokens", () => {
    const token = signSession({ uid: "u1", exp: NOW + 1000 });
    expect(verifySession(token, NOW)?.uid).toBe("u1");
    expect(verifySession(token, NOW + 2000)).toBeNull();
    expect(verifySession(token.slice(0, -2) + "xx", NOW)).toBeNull();
  });
});
