import { daysBetween, type IsoDate } from "./dates";

export type BedStatus = "occupied" | "notice" | "reserved" | "vacant" | "blocked";
export const BED_STATUSES: readonly BedStatus[] = ["occupied", "notice", "reserved", "vacant", "blocked"];

export type TenancyStatus = "active" | "notice" | "ended";

export interface TenancyLike {
  startDate: IsoDate;
  status: TenancyStatus;
  expectedExit: IsoDate | null;
}

/**
 * Bed status is derived, never stored: blocked by the owner, else from the live tenancy.
 * A tenancy that starts in the future reserves the bed.
 */
export function deriveBedStatus(blocked: boolean, tenancy: TenancyLike | null, today: IsoDate): BedStatus {
  if (blocked) return "blocked";
  if (!tenancy || tenancy.status === "ended") return "vacant";
  if (daysBetween(today, tenancy.startDate) > 0) return "reserved";
  if (tenancy.status === "notice") return "notice";
  return "occupied";
}

export interface OccupancySummary {
  total: number;
  counts: Record<BedStatus, number>;
  /** Occupied + on notice, as a share of sellable (not blocked) beds, 0..100. */
  occupancyPct: number;
}

export function summarizeBeds(statuses: BedStatus[]): OccupancySummary {
  const counts: Record<BedStatus, number> = { occupied: 0, notice: 0, reserved: 0, vacant: 0, blocked: 0 };
  for (const s of statuses) counts[s] += 1;
  const sellable = statuses.length - counts.blocked;
  const filled = counts.occupied + counts.notice;
  return {
    total: statuses.length,
    counts,
    occupancyPct: sellable === 0 ? 0 : Math.round((filled / sellable) * 100),
  };
}
