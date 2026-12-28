import { and, asc, desc, eq, isNotNull, lt, ne } from "drizzle-orm";
import {
  addDays,
  canMovePolice,
  checkDocumentFile,
  DOC_TYPES,
  istDate,
  KYC_APPLICANT_DAYS,
  maskIdNumber,
  normalizeIndianPhone,
  NOTICE_VERSION,
  validateIdNumber,
  type ConsentPurpose,
  type DocType,
  type IsoDate,
  type PoliceStatus,
} from "@/domain";
import { documentStore } from "../adapters/storage";
import type { Db } from "../db/client";
import { consentRecords, orgs, properties, residentDocuments, residents } from "../db/schema";
import { badRequest, notFound } from "../errors";
import { newId, newToken } from "../ids";
import { resolveQr } from "./inventory";
import { notifyResident, portalUrl } from "./notify";

export type Resident = typeof residents.$inferSelect;

export interface OnboardingInput {
  name: string;
  phone: string;
  email?: string;
  gender?: "male" | "female" | "other";
  occupation?: string;
  emergencyName: string;
  emergencyPhone: string;
  acceptRules: boolean;
  consentService: boolean;
  consentMarketing: boolean;
}

/**
 * Public move-in form from a property's join QR. Creates an applicant the owner then assigns to a bed.
 * Typing a phone number proves nothing about who holds it, so a number that is already saved keeps its
 * details, consent and link, and the caller gets no link back. The page says the same thing in every case.
 */
export async function submitOnboarding(db: Db, qrToken: string, input: OnboardingInput, now = Date.now()) {
  const hit = await resolveQr(db, qrToken);
  if (!hit || hit.qr.kind !== "join") throw notFound("Form");
  const phone = normalizeIndianPhone(input.phone);
  if (!phone) throw badRequest("Enter a valid 10-digit Indian mobile number");
  const emergencyPhone = normalizeIndianPhone(input.emergencyPhone);
  if (!emergencyPhone) throw badRequest("Enter a valid emergency contact mobile number");
  if (emergencyPhone === phone) throw badRequest("Emergency contact must be a different number");
  if (!input.name.trim()) throw badRequest("Name is required");
  if (!input.emergencyName.trim()) throw badRequest("Emergency contact name is required");
  if (!input.acceptRules) throw badRequest("Please read and accept the house rules and privacy notice");
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) throw badRequest("Email looks wrong");
  const orgId = hit.qr.orgId;

  const resident = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(residents)
      .values({
        id: newId(),
        orgId,
        phone,
        portalToken: newToken(),
        propertyId: hit.property.id,
        name: input.name.trim(),
        email: input.email?.trim() || null,
        gender: input.gender ?? null,
        occupation: input.occupation?.trim() || null,
        emergencyName: input.emergencyName.trim(),
        emergencyPhone,
        status: "applicant",
        consentService: input.consentService,
        consentMarketing: input.consentMarketing,
        rulesAcceptedAt: new Date(now),
      })
      .onConflictDoNothing({ target: [residents.orgId, residents.phone] })
      .returning();
    if (!created) {
      // A past resident who comes back shows up as an applicant again, so staff can give them a bed.
      await tx
        .update(residents)
        .set({ status: "applicant", propertyId: hit.property.id })
        .where(and(eq(residents.orgId, orgId), eq(residents.phone, phone), eq(residents.status, "exited")));
      return null;
    }
    await tx.insert(consentRecords).values(
      (["service", "marketing"] as const).map((purpose) => ({
        id: newId(),
        orgId,
        residentId: created.id,
        purpose,
        granted: purpose === "service" ? input.consentService : input.consentMarketing,
        noticeVersion: NOTICE_VERSION,
        channel: "qr_form" as const,
        createdAt: new Date(now),
      })),
    );
    return created;
  });
  if (!resident) return { propertyName: hit.property.name, demoPortalToken: null };

  await notifyResident(db, resident, {
    kind: "service",
    template: "welcome",
    body: `Welcome to ${hit.property.name}, ${resident.name.split(" ")[0]}! Your move-in form is received. Your resident page (rent, meals, complaints): ${portalUrl(resident)}`,
  });
  // Only the demo shows the private link on screen, and only for a record this form just created, so nobody
  // can re-submit someone else's number to read their page.
  const [org] = await db.select({ isDemo: orgs.isDemo }).from(orgs).where(eq(orgs.id, orgId));
  return { propertyName: hit.property.name, demoPortalToken: org?.isDemo ? resident.portalToken : null };
}

export async function listResidents(db: Db, orgId: string) {
  return db
    .select({ r: residents, propertyName: properties.name })
    .from(residents)
    .innerJoin(properties, eq(properties.id, residents.propertyId))
    .where(eq(residents.orgId, orgId))
    .orderBy(asc(residents.status), asc(residents.name));
}

export async function getResident(db: Db, orgId: string, residentId: string): Promise<Resident> {
  const [r] = await db.select().from(residents).where(and(eq(residents.orgId, orgId), eq(residents.id, residentId)));
  if (!r) throw notFound("Resident");
  return r;
}

export async function getResidentByToken(db: Db, token: string): Promise<Resident | null> {
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(token)) return null;
  const [r] = await db.select().from(residents).where(eq(residents.portalToken, token));
  return r ?? null;
}

export async function listDocuments(db: Db, orgId: string, residentId: string) {
  return db
    .select()
    .from(residentDocuments)
    .where(and(eq(residentDocuments.orgId, orgId), eq(residentDocuments.residentId, residentId)))
    .orderBy(desc(residentDocuments.createdAt));
}

export async function listConsents(db: Db, orgId: string, residentId: string) {
  return db
    .select()
    .from(consentRecords)
    .where(and(eq(consentRecords.orgId, orgId), eq(consentRecords.residentId, residentId)))
    .orderBy(desc(consentRecords.createdAt));
}

/** KYC: store only a masked ID number; the file itself is checked first and encrypted at rest. No Aadhaar files. */
export async function addDocument(
  db: Db,
  orgId: string,
  residentId: string,
  input: { docType: string; idNumber?: string; file?: Buffer },
  now = Date.now(),
) {
  await getResident(db, orgId, residentId);
  if (!DOC_TYPES.includes(input.docType as DocType)) throw badRequest("Unknown document type");
  const docType = input.docType as DocType;
  let masked: string | null = null;
  if (input.idNumber) {
    const err = validateIdNumber(docType, input.idNumber);
    if (err) throw badRequest(err);
    masked = maskIdNumber(docType, input.idNumber);
  }
  if (!input.file && !masked) throw badRequest("Add an ID number or a file");
  const checked = input.file ? checkDocumentFile(docType, input.file) : null;
  if (checked && "error" in checked) throw badRequest(checked.error);
  const fileRef = input.file ? await documentStore().put(orgId, input.file) : null;
  try {
    const [doc] = await db
      .insert(residentDocuments)
      .values({
        id: newId(),
        orgId,
        residentId,
        docType,
        maskedNumber: masked,
        fileRef,
        mime: checked?.mime ?? null,
        sizeBytes: input.file?.length ?? null,
        // Kept until a year after today; the exit flow shortens this (DPDP storage limitation).
        retentionUntil: addDays(istDate(now), KYC_APPLICANT_DAYS),
      })
      .returning();
    return doc;
  } catch (err) {
    // A file with no row could never be found or deleted again.
    if (fileRef) await documentStore().remove(fileRef);
    throw err;
  }
}

export async function readDocumentFile(db: Db, orgId: string, docId: string) {
  const [doc] = await db.select().from(residentDocuments).where(and(eq(residentDocuments.orgId, orgId), eq(residentDocuments.id, docId)));
  if (!doc || !doc.fileRef) throw notFound("Document file");
  return { data: await documentStore().get(doc.fileRef), mime: doc.mime ?? "application/octet-stream", docType: doc.docType };
}

/** Owner deletes one document. The file goes first: if that fails the row stays, so it can be tried again. */
export async function deleteDocument(db: Db, orgId: string, docId: string) {
  const [doc] = await db.select().from(residentDocuments).where(and(eq(residentDocuments.orgId, orgId), eq(residentDocuments.id, docId)));
  if (!doc) throw notFound("Document");
  if (doc.fileRef) await documentStore().remove(doc.fileRef);
  await db.delete(residentDocuments).where(eq(residentDocuments.id, doc.id));
}

/**
 * Delete ID files past their date, for everyone who is not staying now. Runs whenever staff open the app and
 * with the daily jobs, because there is no scheduler. The row stays with the ID type and last four characters;
 * stays, invoices and payments are never touched.
 */
export async function deleteExpiredKycFiles(db: Db, orgId: string, today: IsoDate) {
  const due = await db
    .select({ id: residentDocuments.id, fileRef: residentDocuments.fileRef })
    .from(residentDocuments)
    .innerJoin(residents, eq(residents.id, residentDocuments.residentId))
    .where(and(eq(residentDocuments.orgId, orgId), isNotNull(residentDocuments.fileRef), lt(residentDocuments.retentionUntil, today), ne(residents.status, "active")));
  const result = { deleted: 0, failed: 0 };
  for (const doc of due) {
    try {
      await documentStore().remove(doc.fileRef!);
      await db.update(residentDocuments).set({ fileRef: null, sizeBytes: null }).where(eq(residentDocuments.id, doc.id));
      result.deleted++;
    } catch (err) {
      // The row keeps its file reference, so the next run tries again.
      console.error(`Could not delete expired KYC file of document ${doc.id}`, err);
      result.failed++;
    }
  }
  return result;
}

export async function setPoliceStatus(db: Db, orgId: string, residentId: string, to: PoliceStatus, reference: string | undefined, now = Date.now()) {
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(residents).where(and(eq(residents.orgId, orgId), eq(residents.id, residentId))).for("update");
    if (!r) throw notFound("Resident");
    if (!canMovePolice(r.policeStatus, to)) throw badRequest(`Cannot move verification from ${r.policeStatus} to ${to}`);
    if (to === "submitted" && !reference?.trim()) throw badRequest("Add the police portal reference number");
    const [updated] = await tx
      .update(residents)
      .set({ policeStatus: to, policeReference: reference?.trim() || r.policeReference, policeUpdatedAt: new Date(now) })
      .where(eq(residents.id, r.id))
      .returning();
    return updated;
  });
}

/** Consent change from the resident page. Always recorded; opt-out is one tap. */
export async function setConsent(db: Db, r: Resident, purpose: ConsentPurpose, granted: boolean, channel: "resident_portal" | "staff", now = Date.now()) {
  const patch = purpose === "service" ? { consentService: granted } : { consentMarketing: granted };
  return db.transaction(async (tx) => {
    const [updated] = await tx.update(residents).set(patch).where(eq(residents.id, r.id)).returning();
    await tx.insert(consentRecords).values({ id: newId(), orgId: r.orgId, residentId: r.id, purpose, granted, noticeVersion: NOTICE_VERSION, channel, createdAt: new Date(now) });
    return updated;
  });
}

/** "Find my resident page": always answers the same way so phone numbers cannot be probed. */
export async function requestPortalLink(db: Db, qrToken: string, rawPhone: string) {
  const hit = await resolveQr(db, qrToken);
  if (!hit) throw notFound("QR code");
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone) throw badRequest("Enter a valid 10-digit Indian mobile number");
  const [r] = await db.select().from(residents).where(and(eq(residents.orgId, hit.qr.orgId), eq(residents.phone, phone)));
  if (r && r.status !== "exited") {
    await notifyResident(db, r, {
      kind: "service",
      template: "portal_link",
      body: `Your NestKeep resident page for ${hit.property.name}: ${portalUrl(r)} (do not share this link).`,
      userRequested: true,
    });
  }
  return { ok: true };
}
