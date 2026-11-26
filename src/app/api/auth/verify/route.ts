import { getDb } from "@/server/db/client";
import { StoreError } from "@/server/errors";
import { handle, readBody, str } from "@/server/http";
import { clientIp, rateLimit } from "@/server/ratelimit";
import { startSession } from "@/server/session";
import { verifyOtp } from "@/server/store/auth";

export async function POST(request: Request) {
  return handle(async () => {
    if (!rateLimit(`verify:${clientIp(request)}`, 20, 10 * 60_000)) throw new StoreError(429, "Too many attempts. Try again in a few minutes.");
    const body = await readBody(request);
    const staff = await verifyOtp(await getDb(), str(body, "phone", 20), str(body, "code", 6));
    await startSession(staff);
    return { ok: true, role: staff.role };
  });
}
