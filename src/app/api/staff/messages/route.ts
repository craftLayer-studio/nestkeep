import { getDb } from "@/server/db/client";
import { handle, readBody, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { sendOffer } from "@/server/store/outbox";

/** Owner broadcast (offer / announcement). Marketing consent is enforced in the messaging adapter. */
export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner"]);
    const body = await readBody(request);
    return sendOffer(await getDb(), staff.orgId, str(body, "text", 500));
  });
}
