import { istDate, isMonthKey, monthOf } from "@/domain";
import { getDb } from "@/server/db/client";
import { BadRequest, bool, date, handle, oneOf, optStr, paise, readBody, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { sendOwnerDigest } from "@/server/store/dashboard";
import { ensureInvoices, recordPayment, runReminders, sendReminder, setLateFeeWaived } from "@/server/store/rent";
import { deleteExpiredKycFiles } from "@/server/store/residents";

export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner"]);
    const body = await readBody(request);
    const db = await getDb();
    const today = istDate(Date.now());
    const action = oneOf(body, "action", ["pay", "waive", "remind", "generate", "run-reminders", "daily-jobs"] as const);
    switch (action) {
      case "pay":
        return recordPayment(
          db,
          staff.orgId,
          {
            invoiceId: str(body, "invoiceId", 64),
            amount: paise(body, "amount"),
            expectedBalance: body.expectedBalance === undefined ? undefined : paise(body, "expectedBalance"),
            mode: oneOf(body, "mode", ["upi", "cash", "bank"] as const),
            reference: optStr(body, "reference", 60),
            paidOn: body.paidOn ? date(body, "paidOn") : today,
            recordedBy: staff.name,
          },
          today,
        );
      case "waive":
        return setLateFeeWaived(db, staff.orgId, str(body, "invoiceId", 64), bool(body, "waived"));
      case "remind":
        return sendReminder(db, staff.orgId, str(body, "invoiceId", 64), today);
      case "generate": {
        const month = optStr(body, "month", 7) ?? monthOf(today);
        if (!isMonthKey(month)) throw new BadRequest("month must look like 2026-11");
        return { created: await ensureInvoices(db, staff.orgId, month) };
      }
      case "run-reminders":
        return runReminders(db, staff.orgId, today);
      case "daily-jobs": {
        const reminders = await runReminders(db, staff.orgId, today);
        await sendOwnerDigest(db, staff.orgId, today);
        await deleteExpiredKycFiles(db, staff.orgId, today);
        return reminders;
      }
    }
  });
}
