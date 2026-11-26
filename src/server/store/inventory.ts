import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { deriveBedStatus, summarizeBeds, type BedStatus, type IsoDate } from "@/domain";
import type { Db } from "../db/client";
import { beds, properties, qrCodes, residents, rooms, tenancies } from "../db/schema";
import { badRequest, notFound } from "../errors";
import { newId, newToken } from "../ids";

export type Property = typeof properties.$inferSelect;

export async function listProperties(db: Db, orgId: string): Promise<Property[]> {
  return db.select().from(properties).where(eq(properties.orgId, orgId)).orderBy(asc(properties.createdAt));
}

export async function getProperty(db: Db, orgId: string, propertyId: string): Promise<Property> {
  const [p] = await db.select().from(properties).where(and(eq(properties.orgId, orgId), eq(properties.id, propertyId)));
  if (!p) throw notFound("Property");
  return p;
}

export async function addProperty(
  db: Db,
  orgId: string,
  input: { name: string; address: string; city: string; genderPolicy: "boys" | "girls" | "mixed"; foodIncluded: boolean; licenceNo?: string },
): Promise<Property> {
  return db.transaction(async (tx) => {
    const [p] = await tx
      .insert(properties)
      .values({ id: newId(), orgId, ...input, licenceNo: input.licenceNo ?? null })
      .returning();
    await tx.insert(qrCodes).values([
      { id: newId(), orgId, propertyId: p.id, kind: "join", label: `${p.name}: join / move-in form`, token: newToken() },
      { id: newId(), orgId, propertyId: p.id, kind: "common", label: `${p.name}: main gate`, token: newToken() },
    ]);
    return p;
  });
}

export async function addRoom(db: Db, orgId: string, input: { propertyId: string; number: string; floor: number }) {
  await getProperty(db, orgId, input.propertyId);
  const number = input.number.trim();
  if (!number) throw badRequest("Room number is required");
  const dup = await db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.propertyId, input.propertyId), eq(rooms.number, number)));
  if (dup.length) throw badRequest(`Room ${number} already exists`);
  return db.transaction(async (tx) => {
    const [room] = await tx.insert(rooms).values({ id: newId(), orgId, propertyId: input.propertyId, number, floor: input.floor }).returning();
    await tx.insert(qrCodes).values({ id: newId(), orgId, propertyId: input.propertyId, roomId: room.id, kind: "room", label: `Room ${number}`, token: newToken() });
    return room;
  });
}

export async function addBed(db: Db, orgId: string, input: { roomId: string; label: string; rent: number; deposit: number }) {
  const [room] = await db.select().from(rooms).where(and(eq(rooms.orgId, orgId), eq(rooms.id, input.roomId)));
  if (!room) throw notFound("Room");
  if (!input.label.trim()) throw badRequest("Bed label is required");
  if (!Number.isInteger(input.rent) || input.rent <= 0) throw badRequest("Rent must be more than zero");
  if (!Number.isInteger(input.deposit) || input.deposit < 0) throw badRequest("Deposit cannot be negative");
  const [bed] = await db.insert(beds).values({ id: newId(), orgId, roomId: room.id, label: input.label.trim(), rent: input.rent, deposit: input.deposit }).returning();
  return bed;
}

export async function setBedBlocked(db: Db, orgId: string, bedId: string, blocked: boolean) {
  const [bed] = await db.update(beds).set({ blocked }).where(and(eq(beds.orgId, orgId), eq(beds.id, bedId))).returning();
  if (!bed) throw notFound("Bed");
  return bed;
}

export interface BoardBed {
  id: string;
  label: string;
  rent: number;
  deposit: number;
  status: BedStatus;
  resident: { id: string; name: string } | null;
  tenancyId: string | null;
  startDate: IsoDate | null;
  expectedExit: IsoDate | null;
}

export interface BoardRoom {
  id: string;
  number: string;
  floor: number;
  beds: BoardBed[];
}

export interface BoardProperty extends Property {
  rooms: BoardRoom[];
}

/** Every bed with derived status, grouped by property and room. */
export async function bedBoard(db: Db, orgId: string, today: IsoDate): Promise<BoardProperty[]> {
  const props = await listProperties(db, orgId);
  const roomRows = await db.select().from(rooms).where(eq(rooms.orgId, orgId)).orderBy(asc(rooms.floor), asc(rooms.number));
  const bedRows = await db.select().from(beds).where(eq(beds.orgId, orgId)).orderBy(asc(beds.label));
  const live = bedRows.length
    ? await db
        .select({ t: tenancies, r: { id: residents.id, name: residents.name } })
        .from(tenancies)
        .innerJoin(residents, eq(residents.id, tenancies.residentId))
        .where(and(eq(tenancies.orgId, orgId), ne(tenancies.status, "ended"), inArray(tenancies.bedId, bedRows.map((b) => b.id))))
        .orderBy(asc(tenancies.startDate))
    : [];
  const byBed = new Map<string, (typeof live)[number]>();
  for (const row of live) if (!byBed.has(row.t.bedId)) byBed.set(row.t.bedId, row);

  return props.map((p) => ({
    ...p,
    rooms: roomRows
      .filter((r) => r.propertyId === p.id)
      .map((r) => ({
        id: r.id,
        number: r.number,
        floor: r.floor,
        beds: bedRows
          .filter((b) => b.roomId === r.id)
          .map((b) => {
            const row = byBed.get(b.id) ?? null;
            return {
              id: b.id,
              label: b.label,
              rent: b.rent,
              deposit: b.deposit,
              status: deriveBedStatus(b.blocked, row?.t ?? null, today),
              resident: row?.r ?? null,
              tenancyId: row?.t.id ?? null,
              startDate: row?.t.startDate ?? null,
              expectedExit: row?.t.expectedExit ?? null,
            };
          }),
      })),
  }));
}

export function boardSummary(board: BoardProperty[]) {
  return summarizeBeds(board.flatMap((p) => p.rooms.flatMap((r) => r.beds.map((b) => b.status))));
}

export async function listQrCodes(db: Db, orgId: string) {
  return db
    .select({ qr: qrCodes, propertyName: properties.name })
    .from(qrCodes)
    .innerJoin(properties, eq(properties.id, qrCodes.propertyId))
    .where(eq(qrCodes.orgId, orgId))
    .orderBy(asc(properties.createdAt), asc(qrCodes.kind), asc(qrCodes.label));
}

export async function addCommonQr(db: Db, orgId: string, propertyId: string, label: string) {
  const p = await getProperty(db, orgId, propertyId);
  if (!label.trim()) throw badRequest("Label is required");
  const [qr] = await db.insert(qrCodes).values({ id: newId(), orgId, propertyId: p.id, kind: "common", label: `${p.name}: ${label.trim()}`, token: newToken() }).returning();
  return qr;
}

/** Public lookup of a QR token. Returns null for unknown tokens. */
export async function resolveQr(db: Db, token: string) {
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(token)) return null;
  const [row] = await db
    .select({ qr: qrCodes, property: properties, room: rooms })
    .from(qrCodes)
    .innerJoin(properties, eq(properties.id, qrCodes.propertyId))
    .leftJoin(rooms, eq(rooms.id, qrCodes.roomId))
    .where(eq(qrCodes.token, token));
  return row ?? null;
}
