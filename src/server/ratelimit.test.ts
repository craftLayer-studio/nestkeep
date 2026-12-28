import { describe, expect, it } from "vitest";
import { clientIp } from "./ratelimit";

const from = (headers: Record<string, string>) => clientIp(new Request("https://nestkeep.test/", { headers }));

describe("clientIp", () => {
  it("trusts Cloudflare's header over anything the caller sends", () => {
    expect(from({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1", "x-real-ip": "2.2.2.2" })).toBe("203.0.113.7");
  });
  it("falls back to the first forwarded address, then to one shared key", () => {
    expect(from({ "x-forwarded-for": "198.51.100.4, 10.0.0.1" })).toBe("198.51.100.4");
    expect(from({ "x-real-ip": "2.2.2.2" })).toBe("local");
    expect(from({})).toBe("local");
  });
});
