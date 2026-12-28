import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const DIR = fileURLToPath(new URL(".", import.meta.url));
const screens = readdirSync(DIR).filter((f) => f.endsWith(".tsx"));

/** Nothing leaves the server, so no screen may say that a message was, or will be, sent. */
const FALSE_CLAIMS = [
  /\bsent (to|on|by)\b/i,
  /\b(reminder|receipt|statement|confirmation|digest|link)s? sent\b/i,
  /\$\{r\.\w+\} (already )?sent\b/,
  /on (its|their) way/i,
  /\b(has|have) been told\b/i,
  /told on WhatsApp/i,
  /\bwe send\b/i,
  /arrives? on WhatsApp/i,
  /\breply (if|stop|\d)/i,
];

describe("wording on screens", () => {
  it.each(screens)("%s does not claim a message was sent", (file) => {
    const source = readFileSync(`${DIR}/${file}`, "utf8");
    expect(FALSE_CLAIMS.flatMap((claim) => source.match(claim)?.[0] ?? [])).toEqual([]);
  });
});
