import { describe, expect, it } from "vitest";
import { addDays, addMonths, daysBetween, dueDateFor, formatDate, formatMonth, isIsoDate, istDate, istMidnight } from "./dates";

describe("dates", () => {
  it("gives the IST calendar date for an instant", () => {
    expect(istDate(Date.parse("2026-11-24T18:29:00Z"))).toBe("2026-11-24");
    expect(istDate(Date.parse("2026-11-24T18:31:00Z"))).toBe("2026-11-25");
    expect(istMidnight("2026-11-25")).toBe(Date.parse("2026-11-24T18:30:00Z"));
  });

  it("does calendar arithmetic", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(daysBetween("2026-11-05", "2026-11-12")).toBe(7);
    expect(daysBetween("2026-11-12", "2026-11-05")).toBe(-7);
    expect(addMonths("2026-11", 2)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });

  it("clamps the due day to the month length", () => {
    expect(dueDateFor("2026-11", 5)).toBe("2026-11-05");
    expect(dueDateFor("2026-02", 31)).toBe("2026-02-28");
  });

  it("validates and formats", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(formatMonth("2026-11")).toBe("Nov 2026");
    expect(formatDate("2026-11-05")).toBe("5 Nov 2026");
  });
});
