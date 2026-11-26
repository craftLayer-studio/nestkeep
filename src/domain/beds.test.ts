import { describe, expect, it } from "vitest";
import { deriveBedStatus, summarizeBeds } from "./beds";
import { expectedExitDate, settleDeposit } from "./tenancy";

describe("bed status", () => {
  const t = { startDate: "2026-11-01", status: "active" as const, expectedExit: null };
  it("derives from blocked flag and tenancy", () => {
    expect(deriveBedStatus(true, t, "2026-11-25")).toBe("blocked");
    expect(deriveBedStatus(false, null, "2026-11-25")).toBe("vacant");
    expect(deriveBedStatus(false, t, "2026-11-25")).toBe("occupied");
    expect(deriveBedStatus(false, { ...t, status: "notice", expectedExit: "2026-12-20" }, "2026-11-25")).toBe("notice");
    expect(deriveBedStatus(false, { ...t, startDate: "2026-12-01" }, "2026-11-25")).toBe("reserved");
    expect(deriveBedStatus(false, { ...t, status: "ended" }, "2026-11-25")).toBe("vacant");
  });

  it("summarises occupancy over sellable beds", () => {
    const s = summarizeBeds(["occupied", "occupied", "notice", "vacant", "blocked"]);
    expect(s.total).toBe(5);
    expect(s.counts.vacant).toBe(1);
    expect(s.occupancyPct).toBe(75);
    expect(summarizeBeds([]).occupancyPct).toBe(0);
  });
});

describe("notice and deposit", () => {
  it("computes expected exit", () => {
    expect(expectedExitDate("2026-11-25", 30)).toBe("2026-12-25");
  });

  it("settles the deposit", () => {
    expect(settleDeposit(1800000, 300000, [{ label: "Cleaning", amount: 50000 }])).toEqual({
      deposit: 1800000,
      unpaidDues: 300000,
      deductions: 50000,
      refund: 1450000,
      stillOwed: 0,
    });
    expect(settleDeposit(100000, 300000, []).stillOwed).toBe(200000);
  });
});
