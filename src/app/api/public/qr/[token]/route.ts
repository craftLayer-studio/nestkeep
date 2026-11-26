import { getDb } from "@/server/db/client";
import { StoreError } from "@/server/errors";
import { bool, handle, oneOf, optStr, readBody, str } from "@/server/http";
import { clientIp, rateLimit } from "@/server/ratelimit";
import { requestPortalLink } from "@/server/store/residents";
import { createTicket } from "@/server/store/tickets";
import { logVisitor } from "@/server/store/visitors";

/** Public QR actions: raise a complaint, sign in a visitor, or get my resident link. No login. */
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const { token } = await ctx.params;
    if (!rateLimit(`qr:${clientIp(request)}`, 20, 10 * 60_000)) throw new StoreError(429, "Too many requests. Please wait a few minutes.");
    const body = await readBody(request);
    const db = await getDb();
    const action = oneOf(body, "action", ["ticket", "visitor", "portal-link"] as const);
    if (action === "ticket") {
      return createTicket(db, token, {
        category: str(body, "category", 30),
        description: str(body, "description", 1000),
        name: str(body, "name", 80),
        phone: optStr(body, "phone", 20),
      });
    }
    if (action === "visitor") {
      return logVisitor(db, token, {
        name: str(body, "name", 80),
        phone: str(body, "phone", 20),
        purpose: str(body, "purpose", 200),
        hostRoom: optStr(body, "hostRoom", 10) ?? "",
        acceptNotice: bool(body, "acceptNotice"),
      });
    }
    return requestPortalLink(db, token, str(body, "phone", 20));
  });
}
