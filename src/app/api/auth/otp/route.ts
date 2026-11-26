import { isDemoMode } from "@/server/config";
import { getDb } from "@/server/db/client";
import { StoreError } from "@/server/errors";
import { handle, readBody, str } from "@/server/http";
import { clientIp, rateLimit } from "@/server/ratelimit";
import { requestOtp } from "@/server/store/auth";

export async function POST(request: Request) {
  return handle(async () => {
    if (!rateLimit(`otp:${clientIp(request)}`, 10, 10 * 60_000)) throw new StoreError(429, "Too many attempts. Try again in a few minutes.");
    const body = await readBody(request);
    const { phone, code } = await requestOtp(await getDb(), str(body, "phone", 20));
    // Demo only: show the code on screen. A real OTP adapter sends it by SMS/WhatsApp instead.
    return { phone, sent: true, demoCode: isDemoMode() ? code : null };
  });
}
