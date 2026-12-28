import { istDate, POLICE_STATUSES } from "@/domain";
import { getDb } from "@/server/db/client";
import { BadRequest, date, handle, oneOf, optStr, paise, readBody, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { setPoliceStatus } from "@/server/store/residents";
import { giveNotice, moveIn, setDepositReceived, settleAndExit, withdrawNotice } from "@/server/store/tenancy";

export async function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    const action = oneOf(body, "action", ["move-in", "police", "deposit", "notice", "withdraw-notice", "settle"] as const);
    const staff = await requireStaff(action === "police" ? ["owner", "warden"] : ["owner"]);
    const db = await getDb();
    const today = istDate(Date.now());
    switch (action) {
      case "move-in":
        return moveIn(
          db,
          staff.orgId,
          {
            residentId: str(body, "residentId", 64),
            bedId: str(body, "bedId", 64),
            startDate: date(body, "startDate"),
            rent: body.rent === undefined ? undefined : paise(body, "rent"),
            deposit: body.deposit === undefined ? undefined : paise(body, "deposit"),
            depositPaid: body.depositReceived === undefined ? undefined : paise(body, "depositReceived"),
          },
          today,
        );
      case "police":
        return setPoliceStatus(db, staff.orgId, str(body, "residentId", 64), oneOf(body, "status", POLICE_STATUSES), optStr(body, "reference", 60));
      case "deposit":
        return setDepositReceived(db, staff.orgId, str(body, "tenancyId", 64), { received: paise(body, "received"), expected: paise(body, "expected") });
      case "notice":
        return giveNotice(db, staff.orgId, str(body, "tenancyId", 64), today);
      case "withdraw-notice":
        return withdrawNotice(db, staff.orgId, str(body, "tenancyId", 64));
      case "settle": {
        const raw = body.deductions;
        if (!Array.isArray(raw) || raw.length > 10) throw new BadRequest("deductions must be a list");
        const deductions = raw.map((d, i) => {
          if (typeof d !== "object" || d === null) throw new BadRequest(`deduction ${i + 1} is invalid`);
          const row = d as Record<string, unknown>;
          return { label: str(row, "label", 60), amount: paise(row, "amount") };
        });
        return settleAndExit(db, staff.orgId, str(body, "tenancyId", 64), { deductions, note: optStr(body, "note", 200) }, today);
      }
    }
  });
}
