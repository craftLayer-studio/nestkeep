import { describe, expect, it } from "vitest";
import { canMovePolice, maskIdNumber, validateIdNumber } from "./kyc";
import { InvalidTicketTransition, slaBreached, transitionTicket } from "./tickets";
import { canChangeOptOut, cutoffAt, cutoffLabel, headcount } from "./meals";
import { maySend } from "./consent";
import { summarizeCollection } from "./dashboard";
import { invoiceView } from "./rent";

describe("KYC", () => {
  it("masks Aadhaar to the last four digits", () => {
    expect(maskIdNumber("aadhaar", "1234 5678 9012")).toBe("XXXX XXXX 9012");
    expect(maskIdNumber("pan", "ABCDE1234F")).toBe("XXXXXX234F");
  });
  it("validates ID numbers", () => {
    expect(validateIdNumber("aadhaar", "1234")).not.toBeNull();
    expect(validateIdNumber("aadhaar", "1234 5678 9012")).toBeNull();
    expect(validateIdNumber("pan", "ABCDE1234F")).toBeNull();
  });
  it("moves police verification forward only along allowed steps", () => {
    expect(canMovePolice("not_started", "packet_ready")).toBe(true);
    expect(canMovePolice("not_started", "verified")).toBe(false);
    expect(canMovePolice("submitted", "verified")).toBe(true);
  });
});

describe("tickets", () => {
  it("allows valid transitions only", () => {
    expect(transitionTicket("open", "in_progress")).toBe("in_progress");
    expect(() => transitionTicket("closed", "open")).toThrow(InvalidTicketTransition);
  });
  it("flags SLA breaches for open tickets", () => {
    const created = 0;
    expect(slaBreached("security", created, "open", 3 * 3_600_000)).toBe(true);
    expect(slaBreached("furniture", created, "open", 3 * 3_600_000)).toBe(false);
    expect(slaBreached("security", created, "resolved", 30 * 3_600_000)).toBe(false);
  });
});

describe("meals", () => {
  it("closes dinner opt-out at 4 pm IST", () => {
    const cutoff = cutoffAt("2026-11-25", "dinner");
    expect(cutoff).toBe(Date.parse("2026-11-25T10:30:00Z"));
    expect(canChangeOptOut("2026-11-25", "dinner", cutoff - 1)).toBe(true);
    expect(canChangeOptOut("2026-11-25", "dinner", cutoff)).toBe(false);
  });
  it("closes breakfast the night before", () => {
    expect(cutoffAt("2026-11-25", "breakfast")).toBe(Date.parse("2026-11-24T16:30:00Z"));
    expect(cutoffLabel("breakfast")).toBe("10:00 pm the night before");
    expect(cutoffLabel("dinner")).toBe("4:00 pm");
  });
  it("computes headcount", () => {
    expect(headcount(40, 6)).toBe(34);
    expect(headcount(2, 5)).toBe(0);
  });
});

describe("consent and dashboard", () => {
  it("sends marketing only to opted-in people", () => {
    expect(maySend("marketing", { service: true, marketing: false })).toBe(false);
    expect(maySend("service", { service: true, marketing: false })).toBe(true);
  });
  it("summarises collection", () => {
    const rule = { perDay: 0, graceDays: 0, cap: 0 };
    const views = [
      invoiceView({ rent: 1000, dueDate: "2026-11-05", lateFeeWaived: false }, [{ amount: 1000, paidOn: "2026-11-01" }], "2026-11-10", rule),
      invoiceView({ rent: 1000, dueDate: "2026-11-05", lateFeeWaived: false }, [], "2026-11-10", rule),
    ];
    const s = summarizeCollection(views);
    expect(s).toMatchObject({ billed: 2000, collected: 1000, outstanding: 1000, collectedPct: 50, defaulters: 1 });
  });
});
