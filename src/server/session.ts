import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db/client";
import { StoreError } from "./errors";
import { getStaff, SESSION_TTL_MS, signSession, verifySession, type Role, type StaffUser } from "./store/auth";

export const SESSION_COOKIE = "nk_session";

export async function startSession(staff: StaffUser) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSession({ uid: staff.id, exp: Date.now() + SESSION_TTL_MS }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function currentStaff(): Promise<StaffUser | null> {
  const payload = verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!payload) return null;
  return getStaff(await getDb(), payload.uid);
}

/** For route handlers: the signed-in staff member, with the role checked on the server. */
export async function requireStaff(roles: Role[] = ["owner", "warden"]): Promise<StaffUser> {
  const staff = await currentStaff();
  if (!staff) throw new StoreError(401, "Please sign in");
  if (!roles.includes(staff.role)) throw new StoreError(403, "Only the owner can do this");
  return staff;
}

/** For pages: redirect to login when signed out, or home when the role is not allowed. */
export async function pageStaff(roles: Role[] = ["owner", "warden"]): Promise<StaffUser> {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  if (!roles.includes(staff.role)) redirect("/app/tickets");
  return staff;
}
