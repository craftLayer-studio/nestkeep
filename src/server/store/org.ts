import { eq } from "drizzle-orm";
import { isValidVpa, type LateFeeRule } from "@/domain";
import type { Db } from "../db/client";
import { orgs } from "../db/schema";
import { badRequest, notFound } from "../errors";

export type Org = typeof orgs.$inferSelect;

export async function getOrg(db: Db, orgId: string): Promise<Org> {
  const [org] = await db.select().from(orgs).where(eq(orgs.id, orgId));
  if (!org) throw notFound("Business");
  return org;
}

export function lateFeeRule(org: Org): LateFeeRule {
  return { perDay: org.lateFeePerDay, graceDays: org.lateFeeGraceDays, cap: org.lateFeeCap };
}

export interface OrgSettingsInput {
  name: string;
  upiVpa: string;
  payeeName: string;
  dueDay: number;
  lateFeePerDay: number;
  lateFeeGraceDays: number;
  lateFeeCap: number;
  noticeDays: number;
}

export async function updateOrgSettings(db: Db, orgId: string, input: OrgSettingsInput): Promise<Org> {
  if (!isValidVpa(input.upiVpa)) throw badRequest("Enter a valid UPI ID, like name@bank");
  const int = (v: number, min: number, max: number, label: string) => {
    if (!Number.isInteger(v) || v < min || v > max) throw badRequest(`${label} must be a whole number from ${min} to ${max}`);
  };
  int(input.dueDay, 1, 28, "Due day");
  int(input.lateFeePerDay, 0, 1_000_000, "Late fee per day");
  int(input.lateFeeGraceDays, 0, 30, "Grace days");
  int(input.lateFeeCap, 0, 10_000_000, "Late fee cap");
  int(input.noticeDays, 0, 120, "Notice days");
  if (!input.name.trim() || !input.payeeName.trim()) throw badRequest("Name and payee name are required");
  const [org] = await db
    .update(orgs)
    .set({ ...input, name: input.name.trim(), payeeName: input.payeeName.trim() })
    .where(eq(orgs.id, orgId))
    .returning();
  if (!org) throw notFound("Business");
  return org;
}
