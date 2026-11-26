import { TICKET_STATUSES } from "@/domain";
import { getDb } from "@/server/db/client";
import { handle, optStr, readBody, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { updateTicket } from "@/server/store/tickets";

export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner", "warden"]);
    const body = await readBody(request);
    const status = optStr(body, "status", 20);
    return updateTicket(await getDb(), staff.orgId, str(body, "ticketId", 64), {
      status: status && (TICKET_STATUSES as readonly string[]).includes(status) ? (status as (typeof TICKET_STATUSES)[number]) : undefined,
      assignee: optStr(body, "assignee", 60) ?? (body.assignee === "" ? "" : undefined),
    });
  });
}
