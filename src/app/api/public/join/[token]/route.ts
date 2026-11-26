import { getDb } from "@/server/db/client";
import { StoreError } from "@/server/errors";
import { bool, handle, optStr, readBody, str, BadRequest } from "@/server/http";
import { clientIp, rateLimit } from "@/server/ratelimit";
import { submitOnboarding } from "@/server/store/residents";

export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const { token } = await ctx.params;
    if (!rateLimit(`join:${clientIp(request)}`, 10, 10 * 60_000)) throw new StoreError(429, "Too many requests. Please wait a few minutes.");
    const body = await readBody(request);
    const gender = optStr(body, "gender", 10);
    if (gender && !["male", "female", "other"].includes(gender)) throw new BadRequest("gender is invalid");
    return submitOnboarding(await getDb(), token, {
      name: str(body, "name", 80),
      phone: str(body, "phone", 20),
      email: optStr(body, "email", 120),
      gender: gender as "male" | "female" | "other" | undefined,
      occupation: optStr(body, "occupation", 120),
      emergencyName: str(body, "emergencyName", 80),
      emergencyPhone: str(body, "emergencyPhone", 20),
      acceptRules: bool(body, "acceptRules"),
      consentService: bool(body, "consentService"),
      consentMarketing: bool(body, "consentMarketing"),
    });
  });
}
