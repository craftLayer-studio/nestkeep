import { getDb } from "@/server/db/client";
import { bool, handle, int, oneOf, optStr, paise, readBody, str } from "@/server/http";
import { requireStaff } from "@/server/session";
import { addBed, addCommonQr, addProperty, addRoom, setBedBlocked } from "@/server/store/inventory";

export async function POST(request: Request) {
  return handle(async () => {
    const staff = await requireStaff(["owner"]);
    const body = await readBody(request);
    const db = await getDb();
    const action = oneOf(body, "action", ["property", "room", "bed", "block", "qr"] as const);
    switch (action) {
      case "property":
        return addProperty(db, staff.orgId, {
          name: str(body, "name", 80),
          address: str(body, "address", 200),
          city: str(body, "city", 60),
          genderPolicy: oneOf(body, "genderPolicy", ["boys", "girls", "mixed"] as const),
          foodIncluded: bool(body, "foodIncluded"),
          licenceNo: optStr(body, "licenceNo", 60),
        });
      case "room":
        return addRoom(db, staff.orgId, { propertyId: str(body, "propertyId", 64), number: str(body, "number", 10), floor: int(body, "floor", -2, 50) });
      case "bed":
        return addBed(db, staff.orgId, { roomId: str(body, "roomId", 64), label: str(body, "label", 10), rent: paise(body, "rent"), deposit: paise(body, "deposit") });
      case "block":
        return setBedBlocked(db, staff.orgId, str(body, "bedId", 64), bool(body, "blocked"));
      case "qr":
        return addCommonQr(db, staff.orgId, str(body, "propertyId", 64), str(body, "label", 60));
    }
  });
}
