import { and, eq, isNotNull } from "drizzle-orm";
import { addDays, addMonths, dueDateFor, istDate, monthOf, NOTICE_VERSION, rupees, type IsoDate } from "@/domain";
import { documentStore } from "../adapters/storage";
import { newId, newToken } from "../ids";
import { ensureInvoices } from "../store/rent";
import type { Db } from "./client";
import {
  beds,
  consentRecords,
  invoices,
  mealMenus,
  mealOptOuts,
  orgs,
  outbox,
  payments,
  properties,
  qrCodes,
  residentDocuments,
  residents,
  rooms,
  staffUsers,
  tenancies,
  tickets,
  visitors,
} from "./schema";

/** Fictional demo business. Every name, number and UPI ID here is made up. */
export const DEMO = {
  orgName: "Demo Nest Living",
  owner: { name: "Ramesh Gowda", phone: "+919900011111" },
  warden: { name: "Lakshmi Nair", phone: "+919900022222" },
};

const MENU: Record<string, [string, string, string]> = {
  0: ["Idli, sambar, coconut chutney, filter coffee", "Rice, dal tadka, beans palya, curd, papad", "Chapati, paneer butter masala, jeera rice, salad"],
  1: ["Poha, banana, masala chai", "Rice, sambar, cabbage poriyal, rasam, curd", "Chapati, egg curry / aloo gobi, dal, rice"],
  2: ["Masala dosa, chutney, coffee", "Veg pulao, raita, dal fry, pickle", "Phulka, rajma, rice, gulab jamun"],
};

type Seeded = { orgId: string };


export async function ensureSeeded(db: Db): Promise<void> {
  const existing = await db.select({ id: orgs.id }).from(orgs).limit(1);
  if (existing.length) return;
  await seedDemo(db);
}

/** Delete and re-create the demo business. Visitors upload files to it, so those go too: without a row nothing could find them. */
export async function resetDemo(db: Db, now = Date.now()): Promise<Seeded> {
  const files = await db
    .select({ fileRef: residentDocuments.fileRef })
    .from(residentDocuments)
    .innerJoin(orgs, eq(orgs.id, residentDocuments.orgId))
    .where(and(eq(orgs.isDemo, true), isNotNull(residentDocuments.fileRef)));
  for (const { fileRef } of files) await documentStore().remove(fileRef!);
  await db.delete(orgs).where(eq(orgs.isDemo, true));
  return seedDemo(db, now);
}

export async function seedDemo(db: Db, now = Date.now()): Promise<Seeded> {
  const today = istDate(now);
  const month = monthOf(today);
  const prevMonth = addMonths(month, -1);
  const orgId = newId();
  await db.insert(orgs).values({
    id: orgId,
    name: DEMO.orgName,
    isDemo: true,
    upiVpa: "demo.nestliving@okdemo",
    payeeName: "Demo Nest Living",
    dueDay: 5,
    lateFeePerDay: rupees(50),
    lateFeeGraceDays: 2,
    lateFeeCap: rupees(1000),
    noticeDays: 30,
  });
  await db.insert(staffUsers).values([
    { id: newId(), orgId, name: DEMO.owner.name, phone: DEMO.owner.phone, role: "owner" },
    { id: newId(), orgId, name: DEMO.warden.name, phone: DEMO.warden.phone, role: "warden" },
  ]);

  const props = [
    { id: newId(), name: "Demo Nest Koramangala (Boys)", address: "14, 5th Cross, 6th Block, Koramangala", city: "Bengaluru", genderPolicy: "boys" as const, licenceNo: "BBMP/PG/DEMO/0142" },
    { id: newId(), name: "Demo Nest HSR (Girls)", address: "221, 17th Main, Sector 4, HSR Layout", city: "Bengaluru", genderPolicy: "girls" as const, licenceNo: "BBMP/PG/DEMO/0377" },
  ];
  await db.insert(properties).values(props.map((p) => ({ ...p, orgId, foodIncluded: true })));
  await db.insert(qrCodes).values(
    props.flatMap((p) => [
      { id: newId(), orgId, propertyId: p.id, kind: "join" as const, label: `${p.name}: join / move-in form`, token: newToken() },
      { id: newId(), orgId, propertyId: p.id, kind: "common" as const, label: `${p.name}: main gate`, token: newToken() },
      { id: newId(), orgId, propertyId: p.id, kind: "common" as const, label: `${p.name}: dining hall`, token: newToken() },
    ]),
  );

  // Rooms: [number, floor, sharing, rent per bed (₹), deposit (₹)]
  const layout: Array<[number, string, number, number, number, number]> = [
    [0, "101", 1, 2, 9500, 19000],
    [0, "102", 1, 3, 7500, 15000],
    [0, "103", 1, 1, 13500, 27000],
    [0, "201", 2, 2, 9500, 19000],
    [0, "202", 2, 3, 7500, 15000],
    [0, "203", 2, 2, 9500, 19000],
    [1, "G1", 0, 2, 10500, 21000],
    [1, "G2", 0, 3, 8500, 17000],
    [1, "F1", 1, 1, 14500, 29000],
    [1, "F2", 1, 2, 10500, 21000],
  ];
  const bedRows: Array<{ id: string; roomId: string; propertyIdx: number; label: string; rent: number; deposit: number; roomNumber: string }> = [];
  for (const [pi, number, floor, sharing, rent, deposit] of layout) {
    const roomId = newId();
    await db.insert(rooms).values({ id: roomId, orgId, propertyId: props[pi].id, number, floor });
    await db.insert(qrCodes).values({ id: newId(), orgId, propertyId: props[pi].id, roomId, kind: "room", label: `Room ${number}`, token: newToken() });
    for (let b = 0; b < sharing; b++) {
      bedRows.push({ id: newId(), roomId, propertyIdx: pi, label: String.fromCharCode(65 + b), rent: rupees(rent), deposit: rupees(deposit), roomNumber: number });
    }
  }
  await db.insert(beds).values(bedRows.map((b) => ({ id: b.id, orgId, roomId: b.roomId, label: b.label, rent: b.rent, deposit: b.deposit, blocked: b.roomNumber === "203" && b.label === "B" })));

  // Residents. pay: how this month's rent stands. notice/reserved/applicant are special cases.
  type Plan = { name: string; phone: string; bed?: number; months: number; pay: "paid" | "late" | "partial" | "unpaid" | "prevUnpaid"; notice?: boolean; reserved?: boolean; applicant?: boolean; occupation: string; mk: boolean; police: "verified" | "submitted" | "packet_ready" | "not_started" };
  const plans: Plan[] = [
    { name: "Rahul Verma", phone: "+919811100001", bed: 0, months: 8, pay: "paid", occupation: "Software engineer", mk: true, police: "verified" },
    { name: "Arjun Reddy", phone: "+919811100002", bed: 1, months: 5, pay: "late", occupation: "Analyst", mk: false, police: "verified" },
    { name: "Mohammed Faizan", phone: "+919811100003", bed: 2, months: 3, pay: "unpaid", occupation: "Student, Christ University", mk: true, police: "submitted" },
    { name: "Karthik Iyer", phone: "+919811100004", bed: 3, months: 11, pay: "paid", occupation: "Designer", mk: true, police: "verified", notice: true },
    { name: "Vikram Singh", phone: "+919811100005", bed: 5, months: 2, pay: "partial", occupation: "Sales executive", mk: false, police: "packet_ready" },
    { name: "Aditya Kulkarni", phone: "+919811100006", bed: 6, months: 6, pay: "paid", occupation: "QA engineer", mk: true, police: "verified" },
    { name: "Rohan Das", phone: "+919811100007", bed: 7, months: 4, pay: "paid", occupation: "Student, PES University", mk: false, police: "verified" },
    { name: "Sandeep Yadav", phone: "+919811100008", bed: 8, months: 7, pay: "prevUnpaid", occupation: "Delivery lead", mk: false, police: "verified" },
    { name: "Nikhil Jain", phone: "+919811100009", bed: 10, months: 1, pay: "unpaid", occupation: "Intern", mk: true, police: "not_started" },
    { name: "Priya Sharma", phone: "+919811100010", bed: 13, months: 9, pay: "paid", occupation: "Product manager", mk: true, police: "verified" },
    { name: "Ananya Rao", phone: "+919811100011", bed: 14, months: 4, pay: "paid", occupation: "Student, Jain University", mk: true, police: "verified" },
    { name: "Sneha Patil", phone: "+919811100012", bed: 15, months: 6, pay: "late", occupation: "HR executive", mk: false, police: "verified" },
    { name: "Divya Menon", phone: "+919811100013", bed: 16, months: 2, pay: "partial", occupation: "Nurse", mk: true, police: "submitted" },
    { name: "Fatima Sheikh", phone: "+919811100014", bed: 18, months: 10, pay: "paid", occupation: "Data analyst", mk: false, police: "verified", notice: true },
    { name: "Meghana Gowda", phone: "+919811100015", bed: 19, months: 3, pay: "paid", occupation: "Student, Dayananda Sagar", mk: true, police: "verified" },
    { name: "Ishita Banerjee", phone: "+919811100016", bed: 20, months: 0, pay: "paid", occupation: "UX researcher", mk: true, police: "packet_ready", reserved: true },
    { name: "Pooja Hegde", phone: "+919811100017", months: 0, pay: "paid", occupation: "Student, NIFT", mk: false, police: "not_started", applicant: true },
    { name: "Aman Gupta", phone: "+919811100018", months: 0, pay: "paid", occupation: "Chartered accountant", mk: true, police: "not_started", applicant: true },
  ];
  const created = new Date(now - 40 * 86_400_000);
  const day = (d: IsoDate) => new Date(Date.parse(`${d}T05:30:00Z`));
  const outboxRows: (typeof outbox.$inferInsert)[] = [];
  const residentIds: Record<string, string> = {};

  for (const p of plans) {
    const propertyIdx = p.bed !== undefined ? bedRows[p.bed].propertyIdx : p.name === "Pooja Hegde" ? 1 : 0;
    const rid = newId();
    residentIds[p.name] = rid;
    const isActive = !p.applicant;
    await db.insert(residents).values({
      id: rid,
      orgId,
      propertyId: props[propertyIdx].id,
      name: p.name,
      phone: p.phone,
      gender: propertyIdx === 1 ? "female" : "male",
      occupation: p.occupation,
      emergencyName: "Parent (demo)",
      emergencyPhone: `+91944880${p.phone.slice(-4)}`,
      status: isActive ? "active" : "applicant",
      portalToken: newToken(),
      consentService: true,
      consentMarketing: p.mk,
      rulesAcceptedAt: created,
      policeStatus: p.police,
      policeReference: p.police === "verified" || p.police === "submitted" ? `KSP-TV-DEMO-${p.phone.slice(-4)}` : null,
      policeUpdatedAt: created,
      createdAt: created,
    });
    await db.insert(consentRecords).values([
      { id: newId(), orgId, residentId: rid, purpose: "service", granted: true, noticeVersion: NOTICE_VERSION, channel: "qr_form", createdAt: created },
      { id: newId(), orgId, residentId: rid, purpose: "marketing", granted: p.mk, noticeVersion: NOTICE_VERSION, channel: "qr_form", createdAt: created },
    ]);
    if (p.bed === undefined) continue;

    const bed = bedRows[p.bed];
    const startDate = p.reserved ? addDays(today, 4) : `${addMonths(month, -p.months)}-0${1 + (p.bed % 7)}`;
    const tid = newId();
    const noticeGivenOn = p.notice ? addDays(today, -12) : null;
    await db.insert(tenancies).values({
      id: tid,
      orgId,
      bedId: bed.id,
      residentId: rid,
      startDate,
      rent: bed.rent,
      deposit: bed.deposit,
      depositPaid: bed.deposit,
      noticeDays: 30,
      noticeGivenOn,
      expectedExit: noticeGivenOn ? addDays(noticeGivenOn, 30) : null,
      status: p.notice ? "notice" : "active",
      createdAt: created,
    });
    if (p.reserved) continue;

    for (const m of [prevMonth, month]) {
      if (startDate.slice(0, 7) > m) continue;
      const dueDate = dueDateFor(m, 5);
      const iid = newId();
      await db.insert(invoices).values({ id: iid, orgId, tenancyId: tid, month: m, dueDate, rent: bed.rent, createdAt: day(addDays(dueDate, -6)) });
      const pay = (amount: number, paidOn: IsoDate, mode: "upi" | "cash" = "upi") =>
        db.insert(payments).values({ id: newId(), orgId, invoiceId: iid, amount, mode, reference: mode === "upi" ? `UPI${Math.floor(Math.random() * 1e10)}` : null, paidOn, recordedBy: "seed" });
      const isCurrent = m === month;
      if (!isCurrent) {
        if (p.pay !== "prevUnpaid") await pay(bed.rent, addDays(dueDate, -1));
        continue;
      }
      if (p.pay === "paid") await pay(bed.rent, addDays(dueDate, -2));
      if (p.pay === "late") await pay(bed.rent, addDays(dueDate, 6), "cash");
      if (p.pay === "partial") await pay(Math.round(bed.rent / 2), addDays(dueDate, -1));
      if (p.pay === "unpaid" || p.pay === "partial" || p.pay === "prevUnpaid") {
        for (const stage of [-3, 0, 3, 7]) {
          const sendOn = addDays(dueDate, stage);
          if (sendOn > today) continue;
          outboxRows.push({
            id: newId(), orgId, channel: "whatsapp", toPhone: p.phone, residentId: rid, kind: "service", template: `rent_reminder_${stage}`,
            body: `Hi ${p.name.split(" ")[0]}, your rent for this month ${stage < 0 ? "is due on the 5th" : stage === 0 ? "is due today" : `is ${stage} days late`}. Pay by UPI from your resident page.`,
            status: "prepared", dedupeKey: `rem:${iid}:${stage}`, createdAt: day(sendOn),
          });
        }
      }
    }
  }
  outboxRows.push({
    id: newId(), orgId, channel: "whatsapp", toPhone: "+919811100001", residentId: residentIds["Rahul Verma"], kind: "marketing", template: "offer",
    body: "Refer a friend who moves in this month and get ₹1,000 off your next rent.", status: "prepared", dedupeKey: "offer:seed:1", createdAt: day(addDays(today, -6)),
  });
  outboxRows.push({
    id: newId(), orgId, channel: "whatsapp", toPhone: "+919811100002", residentId: residentIds["Arjun Reddy"], kind: "marketing", template: "offer",
    body: "Refer a friend who moves in this month and get ₹1,000 off your next rent.", status: "skipped", reason: "No marketing consent", dedupeKey: "offer:seed:2", createdAt: day(addDays(today, -6)),
  });
  await db.insert(outbox).values(outboxRows);

  // Menus for today and the next two days, both properties.
  for (const p of props) {
    for (let i = 0; i < 3; i++) {
      const d = addDays(today, i);
      const [b, l, dn] = MENU[i];
      await db.insert(mealMenus).values([
        { id: newId(), orgId, propertyId: p.id, date: d, meal: "breakfast", items: b },
        { id: newId(), orgId, propertyId: p.id, date: d, meal: "lunch", items: l },
        { id: newId(), orgId, propertyId: p.id, date: d, meal: "dinner", items: dn },
      ]);
    }
  }
  const optOut = (name: string, pi: number, offset: number, meal: "breakfast" | "lunch" | "dinner") =>
    db.insert(mealOptOuts).values({ id: newId(), orgId, propertyId: props[pi].id, residentId: residentIds[name], date: addDays(today, offset), meal });
  await optOut("Rahul Verma", 0, 0, "dinner");
  await optOut("Arjun Reddy", 0, 0, "dinner");
  await optOut("Rohan Das", 0, 0, "lunch");
  await optOut("Priya Sharma", 1, 0, "dinner");
  await optOut("Ananya Rao", 1, 1, "breakfast");

  // Tickets across statuses.
  const roomIdOf = async (num: string) => (await db.select({ id: rooms.id, propertyId: rooms.propertyId }).from(rooms).where(and(eq(rooms.orgId, orgId), eq(rooms.number, num)))).find(Boolean)!;
  const t = async (num: string, name: string, cat: string, desc: string, status: "open" | "in_progress" | "resolved" | "closed", hoursAgo: number, assignee?: string) => {
    const room = await roomIdOf(num);
    await db.insert(tickets).values({
      id: newId(), orgId, propertyId: room.propertyId, roomId: room.id, qrLabel: `Room ${num}`, residentId: residentIds[name] ?? null, reporterName: name,
      reporterPhone: plans.find((x) => x.name === name)?.phone ?? null, category: cat, description: desc, status, assignee: assignee ?? null,
      createdAt: new Date(now - hoursAgo * 3_600_000), resolvedAt: status === "resolved" || status === "closed" ? new Date(now - (hoursAgo - 3) * 3_600_000) : null,
    });
  };
  await t("102", "Mohammed Faizan", "water", "No hot water in the bathroom since morning.", "open", 9);
  await t("102", "Karthik Iyer", "wifi", "Wi-Fi keeps disconnecting after 10 pm.", "in_progress", 20, "Lakshmi Nair");
  await t("G2", "Sneha Patil", "cleaning", "Room not cleaned for two days.", "open", 3);
  await t("101", "Rahul Verma", "electrical", "Tube light flickering near the study table.", "resolved", 30, "Electrician (Manju)");
  await t("F2", "Meghana Gowda", "furniture", "Wardrobe hinge broken.", "closed", 80, "Carpenter");

  // Visitors today.
  const gate = props[1];
  await db.insert(visitors).values([
    { id: newId(), orgId, propertyId: gate.id, hostResidentId: residentIds["Ananya Rao"], hostRoom: "G1", name: "Shalini Rao", phone: "+919845055501", purpose: "Parent visit", noticeVersion: NOTICE_VERSION, inAt: new Date(now - 2 * 3_600_000), outAt: new Date(now - 3_600_000) },
    { id: newId(), orgId, propertyId: props[0].id, hostResidentId: residentIds["Rahul Verma"], hostRoom: "101", name: "Courier (Demo Express)", phone: "+919845055502", purpose: "Parcel delivery", noticeVersion: NOTICE_VERSION, inAt: new Date(now - 40 * 60_000) },
  ]);
  // Reserved beds starting this month get their first invoice the normal way.
  await ensureInvoices(db, orgId, month);
  return { orgId };
}
