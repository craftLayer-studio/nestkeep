import { getDb } from "@/server/db/client";
import { handle, int, paise, readBody, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { updateOrgSettings } from "@/server/store/org";

export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner"]);
    const body = await readBody(request);
    return updateOrgSettings(await getDb(), staff.orgId, {
      name: str(body, "name", 80),
      upiVpa: str(body, "upiVpa", 100),
      payeeName: str(body, "payeeName", 80),
      dueDay: int(body, "dueDay", 1, 28),
      lateFeePerDay: paise(body, "lateFeePerDay"),
      lateFeeGraceDays: int(body, "lateFeeGraceDays", 0, 30),
      lateFeeCap: paise(body, "lateFeeCap"),
      noticeDays: int(body, "noticeDays", 0, 120),
    });
  });
}
