import { afterEach, describe, expect, it, vi } from "vitest";
import { isDemoMode, sessionSecret } from "./config";

afterEach(() => vi.unstubAllEnvs());

describe("sessionSecret", () => {
  it("refuses to run in production without a secret, even in demo mode", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_MODE", "1");
    vi.stubEnv("SESSION_SECRET", "");
    expect(() => sessionSecret()).toThrow("SESSION_SECRET must be set");
  });

  it("uses the configured secret", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "a-long-enough-secret-value");
    expect(sessionSecret()).toBe("a-long-enough-secret-value");
  });
});

describe("isDemoMode", () => {
  it("is off in production unless it is switched on", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_MODE", "");
    expect(isDemoMode()).toBe(false);
    vi.stubEnv("DEMO_MODE", "1");
    expect(isDemoMode()).toBe(true);
  });
});
