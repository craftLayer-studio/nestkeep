import { boolean, date, index, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey();
const orgId = () => text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" });
const createdAt = () => timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** One PG business (the tenant of NestKeep). */
export const orgs = pgTable("orgs", {
  id: id(),
  name: text("name").notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  upiVpa: text("upi_vpa").notNull(),
  payeeName: text("payee_name").notNull(),
  dueDay: integer("due_day").notNull().default(5),
  lateFeePerDay: integer("late_fee_per_day_paise").notNull().default(5000),
  lateFeeGraceDays: integer("late_fee_grace_days").notNull().default(2),
  lateFeeCap: integer("late_fee_cap_paise").notNull().default(100000),
  noticeDays: integer("notice_days").notNull().default(30),
  createdAt: createdAt(),
});

export const staffUsers = pgTable(
  "staff_users",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    role: text("role", { enum: ["owner", "warden"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("staff_phone_uq").on(t.phone)],
);

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: id(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: ts("expires_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    consumedAt: ts("consumed_at"),
    createdAt: createdAt(),
  },
  (t) => [index("otp_phone_idx").on(t.phone)],
);

export const properties = pgTable("properties", {
  id: id(),
  orgId: orgId(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  genderPolicy: text("gender_policy", { enum: ["boys", "girls", "mixed"] }).notNull(),
  foodIncluded: boolean("food_included").notNull().default(true),
  licenceNo: text("licence_no"),
  createdAt: createdAt(),
});

export const rooms = pgTable(
  "rooms",
  {
    id: id(),
    orgId: orgId(),
    propertyId: text("property_id").notNull().references(() => properties.id, { onDelete: "cascade" }),
    number: text("number").notNull(),
    floor: integer("floor").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("room_number_uq").on(t.propertyId, t.number)],
);

export const beds = pgTable("beds", {
  id: id(),
  orgId: orgId(),
  roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  rent: integer("rent_paise").notNull(),
  deposit: integer("deposit_paise").notNull(),
  blocked: boolean("blocked").notNull().default(false),
  createdAt: createdAt(),
});

/** QR codes: one per room, plus common areas (gate, kitchen) and a join (onboarding) code per property. */
export const qrCodes = pgTable(
  "qr_codes",
  {
    id: id(),
    orgId: orgId(),
    propertyId: text("property_id").notNull().references(() => properties.id, { onDelete: "cascade" }),
    roomId: text("room_id").references(() => rooms.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["room", "common", "join"] }).notNull(),
    label: text("label").notNull(),
    token: text("token").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("qr_token_uq").on(t.token)],
);

/** Residents are the CRM: keyed by E.164 phone per org. */
export const residents = pgTable(
  "residents",
  {
    id: id(),
    orgId: orgId(),
    propertyId: text("property_id").notNull().references(() => properties.id),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    gender: text("gender", { enum: ["male", "female", "other"] }),
    occupation: text("occupation"),
    emergencyName: text("emergency_name"),
    emergencyPhone: text("emergency_phone"),
    status: text("status", { enum: ["applicant", "active", "exited"] }).notNull(),
    portalToken: text("portal_token").notNull(),
    consentService: boolean("consent_service").notNull().default(false),
    consentMarketing: boolean("consent_marketing").notNull().default(false),
    rulesAcceptedAt: ts("rules_accepted_at"),
    policeStatus: text("police_status", { enum: ["not_started", "packet_ready", "submitted", "verified", "rejected"] })
      .notNull()
      .default("not_started"),
    policeReference: text("police_reference"),
    policeUpdatedAt: ts("police_updated_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("resident_phone_uq").on(t.orgId, t.phone), uniqueIndex("resident_portal_uq").on(t.portalToken)],
);

export const consentRecords = pgTable("consent_records", {
  id: id(),
  orgId: orgId(),
  residentId: text("resident_id").notNull().references(() => residents.id, { onDelete: "cascade" }),
  purpose: text("purpose", { enum: ["service", "marketing"] }).notNull(),
  granted: boolean("granted").notNull(),
  noticeVersion: text("notice_version").notNull(),
  channel: text("channel", { enum: ["qr_form", "resident_portal", "staff"] }).notNull(),
  createdAt: createdAt(),
});

export const residentDocuments = pgTable("resident_documents", {
  id: id(),
  orgId: orgId(),
  residentId: text("resident_id").notNull().references(() => residents.id, { onDelete: "cascade" }),
  docType: text("doc_type").notNull(),
  maskedNumber: text("masked_number"),
  fileRef: text("file_ref"),
  mime: text("mime"),
  sizeBytes: integer("size_bytes"),
  retentionUntil: date("retention_until", { mode: "string" }),
  createdAt: createdAt(),
});

export const tenancies = pgTable(
  "tenancies",
  {
    id: id(),
    orgId: orgId(),
    bedId: text("bed_id").notNull().references(() => beds.id),
    residentId: text("resident_id").notNull().references(() => residents.id),
    startDate: date("start_date", { mode: "string" }).notNull(),
    rent: integer("rent_paise").notNull(),
    deposit: integer("deposit_paise").notNull(),
    depositPaid: integer("deposit_paid_paise").notNull().default(0),
    noticeDays: integer("notice_days").notNull(),
    noticeGivenOn: date("notice_given_on", { mode: "string" }),
    expectedExit: date("expected_exit", { mode: "string" }),
    exitDate: date("exit_date", { mode: "string" }),
    status: text("status", { enum: ["active", "notice", "ended"] }).notNull(),
    depositDeductions: integer("deposit_deductions_paise"),
    depositDeductionNote: text("deposit_deduction_note"),
    depositRefund: integer("deposit_refund_paise"),
    settledAt: ts("settled_at"),
    createdAt: createdAt(),
  },
  (t) => [index("tenancy_bed_idx").on(t.bedId), index("tenancy_resident_idx").on(t.residentId)],
);

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    orgId: orgId(),
    tenancyId: text("tenancy_id").notNull().references(() => tenancies.id),
    month: text("month").notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    rent: integer("rent_paise").notNull(),
    lateFeeWaived: boolean("late_fee_waived").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("invoice_month_uq").on(t.tenancyId, t.month)],
);

export const payments = pgTable("payments", {
  id: id(),
  orgId: orgId(),
  invoiceId: text("invoice_id").notNull().references(() => invoices.id),
  amount: integer("amount_paise").notNull(),
  mode: text("mode", { enum: ["upi", "cash", "bank", "deposit"] }).notNull(),
  reference: text("reference"),
  paidOn: date("paid_on", { mode: "string" }).notNull(),
  recordedBy: text("recorded_by"),
  createdAt: createdAt(),
});

/** Simulated messaging: every WhatsApp message is written here and shown in the UI. */
export const outbox = pgTable(
  "outbox",
  {
    id: id(),
    orgId: orgId(),
    channel: text("channel", { enum: ["whatsapp", "sms", "email"] }).notNull(),
    toPhone: text("to_phone").notNull(),
    residentId: text("resident_id"),
    kind: text("kind", { enum: ["service", "marketing"] }).notNull(),
    template: text("template").notNull(),
    body: text("body").notNull(),
    // "sent" is only on old rows: nothing was ever sent (see src/domain/messages.ts).
    status: text("status", { enum: ["prepared", "sent", "skipped"] }).notNull(),
    reason: text("reason"),
    dedupeKey: text("dedupe_key"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("outbox_dedupe_uq").on(t.orgId, t.dedupeKey)],
);

export const tickets = pgTable("tickets", {
  id: id(),
  orgId: orgId(),
  propertyId: text("property_id").notNull().references(() => properties.id),
  roomId: text("room_id").references(() => rooms.id),
  qrLabel: text("qr_label").notNull(),
  residentId: text("resident_id").references(() => residents.id),
  reporterName: text("reporter_name").notNull(),
  reporterPhone: text("reporter_phone"),
  category: text("category").notNull(),
  description: text("description").notNull(),
  status: text("status", { enum: ["open", "in_progress", "resolved", "closed"] }).notNull(),
  assignee: text("assignee"),
  resolvedAt: ts("resolved_at"),
  createdAt: createdAt(),
});

export const mealMenus = pgTable(
  "meal_menus",
  {
    id: id(),
    orgId: orgId(),
    propertyId: text("property_id").notNull().references(() => properties.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    meal: text("meal", { enum: ["breakfast", "lunch", "dinner"] }).notNull(),
    items: text("items").notNull(),
  },
  (t) => [uniqueIndex("menu_uq").on(t.propertyId, t.date, t.meal)],
);

export const mealOptOuts = pgTable(
  "meal_opt_outs",
  {
    id: id(),
    orgId: orgId(),
    propertyId: text("property_id").notNull().references(() => properties.id, { onDelete: "cascade" }),
    residentId: text("resident_id").notNull().references(() => residents.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    meal: text("meal", { enum: ["breakfast", "lunch", "dinner"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("optout_uq").on(t.residentId, t.date, t.meal)],
);

export const visitors = pgTable("visitors", {
  id: id(),
  orgId: orgId(),
  propertyId: text("property_id").notNull().references(() => properties.id),
  hostResidentId: text("host_resident_id").references(() => residents.id),
  hostRoom: text("host_room").notNull(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  purpose: text("purpose").notNull(),
  noticeVersion: text("notice_version").notNull(),
  inAt: ts("in_at").notNull(),
  outAt: ts("out_at"),
});
