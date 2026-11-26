/** Runtime configuration from the environment, with safe dev fallbacks. */
const DEV_SECRET = "nestkeep-dev-only-secret-change-me";
let warned = false;

export function appUrl(): string {
  return (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");
}

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "1") {
    throw new Error("SESSION_SECRET must be set (16+ characters) in production");
  }
  if (!warned) {
    warned = true;
    console.warn("[nestkeep] SESSION_SECRET not set: using an insecure dev fallback. Set it in .env.");
  }
  return DEV_SECRET;
}

/** Key for encrypting KYC files at rest. Derived from SESSION_SECRET when KYC_KEY is not set. */
export function kycKeySource(): string {
  return process.env.KYC_KEY || sessionSecret();
}

/** Demo mode shows OTPs on screen. On unless explicitly turned off in production. */
export function isDemoMode(): boolean {
  if (process.env.DEMO_MODE === "0") return false;
  return process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "1";
}

export function uploadsDir(): string {
  return process.env.UPLOADS_DIR || `${process.cwd()}/.data/uploads`;
}
