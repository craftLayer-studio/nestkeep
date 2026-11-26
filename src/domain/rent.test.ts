import { describe, expect, it } from "vitest";
import { checkPayment, invoiceView, lateFeeFor, reminderStage, reminderText, type LateFeeRule } from "./rent";
import { formatINR } from "./money";

const rule: LateFeeRule = { perDay: 10000, graceDays: 2, cap: 100000 };
const inv = { rent: 900000, dueDate: "2026-11-05", lateFeeWaived: false };

describe("late fee", () => {
  it("starts after the grace period and is capped", () => {
    expect(lateFeeFor(0, rule)).toBe(0);
    expect(lateFeeFor(2, rule)).toBe(0);
    expect(lateFeeFor(3, rule)).toBe(10000);
    expect(lateFeeFor(50, rule)).toBe(100000);
  });
});

describe("invoiceView", () => {
  it("is due before the due date and overdue after", () => {
    expect(invoiceView(inv, [], "2026-11-03", rule).status).toBe("due");
    const late = invoiceView(inv, [], "2026-11-10", rule);
    expect(late.status).toBe("overdue");
    expect(late.daysLate).toBe(5);
    expect(late.lateFee).toBe(30000);
    expect(late.balance).toBe(930000);
  });

  it("handles partial payments", () => {
    const v = invoiceView(inv, [{ amount: 400000, paidOn: "2026-11-02" }], "2026-11-04", rule);
    expect(v.status).toBe("partial");
    expect(v.balance).toBe(500000);
    const late = invoiceView(inv, [{ amount: 400000, paidOn: "2026-11-02" }], "2026-11-09", rule);
    expect(late.status).toBe("overdue");
    expect(late.lateFee).toBe(20000);
  });

  it("stops the late fee when rent is cleared", () => {
    const v = invoiceView(inv, [{ amount: 900000, paidOn: "2026-11-09" }], "2026-11-25", rule);
    expect(v.lateFee).toBe(20000);
    expect(v.balance).toBe(20000);
    expect(v.status).toBe("overdue");
    const settled = invoiceView(inv, [{ amount: 900000, paidOn: "2026-11-09" }, { amount: 20000, paidOn: "2026-11-25" }], "2026-11-25", rule);
    expect(settled.status).toBe("paid");
    expect(settled.balance).toBe(0);
  });

  it("drops the late fee when waived", () => {
    const v = invoiceView({ ...inv, lateFeeWaived: true }, [], "2026-11-20", rule);
    expect(v.lateFee).toBe(0);
    expect(v.balance).toBe(900000);
  });
});

describe("reminders", () => {
  it("picks the latest stage reached", () => {
    expect(reminderStage("2026-11-05", "2026-11-01")).toBeNull();
    expect(reminderStage("2026-11-05", "2026-11-02")).toBe(-3);
    expect(reminderStage("2026-11-05", "2026-11-05")).toBe(0);
    expect(reminderStage("2026-11-05", "2026-11-09")).toBe(3);
    expect(reminderStage("2026-11-05", "2026-11-30")).toBe(7);
  });

  it("writes a friendly message", () => {
    const text = reminderText({ residentName: "Rahul Verma", month: "Nov 2026", balance: 900000, dueDate: "5 Nov", stage: 3, payLink: "http://x", formatAmount: formatINR });
    expect(text).toContain("Hi Rahul");
    expect(text).toContain("₹9,000");
    expect(text).toContain("3 days late");
  });

  it("rejects overpayment and zero", () => {
    expect(checkPayment(0, 100)).not.toBeNull();
    expect(checkPayment(101, 100)).not.toBeNull();
    expect(checkPayment(100, 100)).toBeNull();
  });
});
