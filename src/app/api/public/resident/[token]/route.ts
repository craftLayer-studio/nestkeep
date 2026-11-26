import { istDate, MEALS } from "@/domain";
import { getDb } from "@/server/db/client";
import { notFound, StoreError } from "@/server/errors";
import { bool, date, handle, oneOf, readBody } from "@/server/http";
import { clientIp, rateLimit } from "@/server/ratelimit";
import { setOptOut } from "@/server/store/meals";
import { getResidentByToken, setConsent } from "@/server/store/residents";
import { currentTenancy, giveNotice } from "@/server/store/tenancy";

/** Resident page actions, authorised by the private link token. */
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const { token } = await ctx.params;
    if (!rateLimit(`res:${clientIp(request)}`, 60, 10 * 60_000)) throw new StoreError(429, "Too many requests. Please wait a few minutes.");
    const db = await getDb();
    const r = await getResidentByToken(db, token);
    if (!r) throw notFound("Resident page");
    const body = await readBody(request);
    const action = oneOf(body, "action", ["meal", "consent", "notice"] as const);
    if (action === "meal") {
      await setOptOut(db, r, { date: date(body, "date"), meal: oneOf(body, "meal", MEALS), skip: bool(body, "skip") });
      return { ok: true };
    }
    if (action === "consent") {
      await setConsent(db, r, oneOf(body, "purpose", ["service", "marketing"] as const), bool(body, "granted"), "resident_portal");
      return { ok: true };
    }
    const t = await currentTenancy(db, r.orgId, r.id);
    if (!t) throw notFound("Stay");
    return giveNotice(db, r.orgId, t.id, istDate(Date.now()));
  });
}
