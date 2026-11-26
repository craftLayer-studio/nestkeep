import { getDb } from "@/server/db/client";
import { handle, readBody, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { checkOutVisitor } from "@/server/store/visitors";

export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner", "warden"]);
    const body = await readBody(request);
    return checkOutVisitor(await getDb(), staff.orgId, str(body, "visitorId", 64));
  });
}
