import { describe, expect, it } from "vitest";
import { formatPhone, normalizeIndianPhone, waMeLink } from "./phone";

describe("phone", () => {
  it("normalises Indian mobiles to E.164", () => {
    expect(normalizeIndianPhone("98450 12345")).toBe("+919845012345");
    expect(normalizeIndianPhone("+91 98450-12345")).toBe("+919845012345");
    expect(normalizeIndianPhone("09845012345")).toBe("+919845012345");
    expect(normalizeIndianPhone("919845012345")).toBe("+919845012345");
  });

  it("rejects non-mobiles", () => {
    expect(normalizeIndianPhone("12345")).toBeNull();
    expect(normalizeIndianPhone("5845012345")).toBeNull();
    expect(normalizeIndianPhone("abc")).toBeNull();
  });

  it("formats and builds wa.me links", () => {
    expect(formatPhone("+919845012345")).toBe("+91 98450 12345");
    expect(waMeLink("+919845012345", "hi there")).toBe("https://wa.me/919845012345?text=hi%20there");
  });
});
