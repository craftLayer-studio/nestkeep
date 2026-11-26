import { MEALS } from "@/domain";
import { getDb } from "@/server/db/client";
import { date, handle, oneOf, readBody, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { setMenu } from "@/server/store/meals";

export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner", "warden"]);
    const body = await readBody(request);
    await setMenu(await getDb(), staff.orgId, {
      propertyId: str(body, "propertyId", 64),
      date: date(body, "date"),
      meal: oneOf(body, "meal", MEALS),
      items: str(body, "items", 300),
    });
    return { ok: true };
  });
}
