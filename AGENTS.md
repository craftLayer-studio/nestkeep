# NestKeep — agent brief

Read this before editing any NestKeep doc or building any NestKeep feature.

## Context in five lines

1. NestKeep is a CraftLayer vertical product for PGs, hostels and co-living operators in India (20–500 beds).
2. Wedge: rent collection that runs itself (UPI Autopay, reminders, late fees) plus a QR in every room and common area for complaints, maintenance, meal opt-out and visitor log.
3. Money story: owner gets rent on time, saves food cost, recovers electricity cost, and fills vacant beds faster.
4. Priced per bed per month, anchored to Indian PG software at ₹26–₹35 per bed.
5. India-first, built on the shared [`core/`](https://github.com/craftLayer-studio/craftlayer-core/blob/main/README.md) platform.

## Reading order

1. [README.md](README.md)
2. [docs/01-product-plan.md](docs/01-product-plan.md)
3. [docs/05-pricing-and-revenue.md](docs/05-pricing-and-revenue.md)
4. [docs/06-go-to-market-and-onboarding.md](docs/06-go-to-market-and-onboarding.md)
5. [docs/04-market-research.md](docs/04-market-research.md)
6. [docs/02-problems-and-benefits.md](docs/02-problems-and-benefits.md) and [docs/03-pros-cons-risks.md](docs/03-pros-cons-risks.md)

## Glossary

| Term | Meaning |
|---|---|
| PG | Paying guest accommodation: shared or single rooms rented per bed, often with meals |
| Co-living | Professionally managed shared housing, usually branded (Zolo, Stanza Living and smaller operators) |
| Bed | The unit of sale and of pricing; a room has 1–6 beds |
| Resident / tenant | Person occupying a bed; used interchangeably |
| Sharing | Occupancy type: single, double, triple sharing |
| Bed board | Grid of all beds with status: occupied, vacant, on notice, reserved, blocked |
| Notice period | Days a resident must inform before leaving (often 30) |
| Deposit settlement | Refund of security deposit minus dues and damages at exit |
| Meal opt-out | Resident marks a meal they will skip before a cut-off time |
| Sub-meter | Meter per room or floor used to split electricity cost |
| UPI Autopay | NPCI recurring mandate; debits up to ₹15,000 per transaction do not need extra authentication per RBI framework |
| Police verification | Tenant details submitted to local police per city or state directive |
| KYC | Identity document collection and checks (Aadhaar masked, PAN, college/employee ID) |

## Decisions already made

| Decision | Reason |
|---|---|
| Per-bed pricing with a monthly minimum | Matches how owners think (revenue per bed) and how competitors charge (₹26–₹35 per bed) |
| Rent collection is the P0 anchor, not food or QR | Rent is the owner's biggest daily pain and the strongest retention hook |
| Money goes to the owner's account directly (Razorpay route or owner's own UPI); NestKeep does not hold funds | Avoids payment-aggregator licensing |
| Police verification: prepare and track the packet; owner submits on the state portal | Portals differ by state and need the owner's login |
| No Aadhaar files, only the last 4 digits; other ID files encrypted; delete after exit plus retention period | Software cannot tell whether an image is masked; DPDP purpose and storage limitation |
| Electricity billed at actual per-unit cost by default | Reselling power above tariff can breach state electricity rules (to be verified per state) |
| No brokerage or listing marketplace in year 1 | Focus on operations; lead page drives owner's own leads |

## Open questions

1. Name conflict check: searches on 2026-11-24 found no PG, hostel or property-software brand called NestKeep. Nearby marks: "NestKeeeper" (poultry app, iOS), Google Nest (smart home). Run an IPO trademark search in Class 9, 36 and 42 before launch. Alternatives if blocked: **BedBook**, **PGPilot**.
2. Late-fee legality: is a fixed daily late fee enforceable without a written agreement clause? Ship templated rent agreement clause; get legal review.
3. Which states to support first for police-verification packet formats (Karnataka, Telangana, Maharashtra, Delhi)?
4. Can UPI Autopay mandates above ₹15,000 work smoothly with the additional-authentication step each month? Test with Razorpay and Cashfree.
5. Should NestKeep charge residents a convenience fee on card payments (common practice) or absorb it?
6. Is there demand for deposit-free move-in via a partner (deposit insurance)? Explore in P2.
7. GST on PG rent: exemption applies only up to ₹20,000 per person per month for stays of 90+ days; rate on non-exempt stays needs confirmation after the September 2025 changes.

## Rules for agents editing these docs

- Follow [CONVENTIONS.md](https://github.com/craftLayer-studio/craftlayer-products/blob/main/CONVENTIONS.md): sources with access date, unsourced numbers labelled **(estimate)**.
- Reference core modules instead of re-specifying them.
- Tie every new feature to one metric: acquisition, activation, retention, revenue or referral.

## Code

Next.js 16 (App Router, webpack) + React 19, TypeScript strict, Astryx design system (theme `butter`), Drizzle ORM on Postgres (PGlite file DB in dev, in-memory PGlite in tests), Vitest.

### Structure

| Path | What |
|---|---|
| `src/domain/` | Pure business rules, no React/Next/IO: money (paise), dates (IST), phone (E.164), rent and late fees, reminders, beds, tenancy and deposit, KYC masking, police status, tickets and SLA, meals and cut-offs, consent, dashboard sums. Unit tests next to each file |
| `src/server/db/` | `schema.ts`, `client.ts` (PGlite or `pg` when `DATABASE_URL` is set), `migrations/` (drizzle-kit, committed), `seed.ts` (fictional demo business) |
| `src/server/store/` | Data access and use cases. Every function takes `orgId` and filters by it |
| `src/server/adapters/` | Messaging (simulated WhatsApp to `outbox`, consent enforced here), payments (UPI intent), document storage (AES-256-GCM files) |
| `src/server/http.ts`, `session.ts`, `ratelimit.ts` | Input parsing, signed httpOnly session cookie and role checks, in-memory rate limiter for public endpoints |
| `src/app/api/` | Thin route handlers: parse, validate, `requireStaff(roles)`, call the store, JSON |
| `src/app/app/` | Staff and owner screens (server components load data, `src/components/*View.tsx` render with Astryx) |
| `src/app/q`, `join`, `r` | Public pages: room/common QR, move-in form, resident page (private token link) |
| `src/server/store.test.ts` | Integration tests against in-memory PGlite |

### Commands

`pnpm dev` · `pnpm build` · `pnpm typecheck` · `pnpm lint` · `pnpm test` · `pnpm db:generate` · `pnpm db:seed` · `pnpm exec astryx doctor --built .next`

### Rules

- Money is integer paise; times are UTC `timestamptz`, calendar dates are IST `YYYY-MM-DD`. Display in Asia/Kolkata.
- Never trust client totals: balances, late fees and payment limits are computed on the server (`invoiceView`).
- Every business row has `org_id`; every query filters by it. Residents are keyed by E.164 phone per org.
- Consent: two separate, unticked opt-ins (service, marketing), each change recorded in `consent_records`. Only the messaging adapter writes messages, and it checks consent.
- Messages are simulated: status `prepared` (old rows say `sent`). No screen, toast or message body may say a message was or will be sent, or that a reply does something. `src/components/wording.test.ts` checks the screens.
- Public QR tokens and resident links are 128-bit random tokens; public endpoints are rate-limited by `clientIp` (`cf-connecting-ip` first).
- A phone number typed on a public page proves nothing: a saved number keeps its details, consent and link, and the answer is the same either way.
- Money and status changes run in one transaction that locks the parent row first (`lockTenancy` for anything on a stay) and checks again after the lock. Screens send the balance or total they showed, so a second tap is refused.
- Deposit received (`tenancies.deposit_paid_paise`) is only what staff typed, never assumed. It is one running total; there is no row per receipt yet.
- One-time codes are shown only for staff of the demo business. Everyone else: newest code only, and the guess is counted before it is compared.
- Roles (`owner`, `warden`) are checked on the server in every staff route. Warden: beds (read), residents, KYC upload, police status, tickets, meals, visitors. Owner: everything.
- KYC: store masked ID numbers only; refuse Aadhaar files (old ones stay readable and deletable); type read from the bytes; files encrypted at rest; retention date set, shortened at exit. `deleteExpiredKycFiles` runs in the staff layout and the daily jobs because there is no scheduler. Bump `NOTICE_VERSION` when the notice text changes.
- UI: start pages from Astryx templates and components; no raw `div`/`span` layout, no hex or px, no Tailwind. Brand colours via the theme only.
- Commits: conventional (`feat:`, `fix:`, `docs:`, `test:`, `chore:`). No AI co-author trailers or "Generated with" lines.

<!-- ASTRYX:START -->
Astryx v0.7.17 · 174 components
CLI: run every command as `pnpm exec astryx <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.
Before you deliver a build, run `astryx doctor --built <dir>`; don't deliver it if it fails.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then tokens (var(--color-*|--spacing-*|--radius-*)). No raw hex/px. No StyleX/Tailwind compiler here — don't use xstyle/utility classes directly. Some templates use StyleX and need a compiler plugin; see `astryx docs styling-overview`.
- THEMES: palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app (`editor set <name> spacing tight`), never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page: `editor how "<ask>"` names the `set … --on <part>` line. No app yet: `astryx experimental theme preview app <dir>` makes a starter app that shows the theme. To make or change a theme (colors, fonts, corners, spacing, a look from a picture), prefer the experimental theme editor over hand-written theme files: `astryx experimental theme editor new <name> --like neutral`, then `editor set <name> <thing> <value>` or `editor how "<what you want>"`; wire it with `astryx theme add <name>`; after each change look at it with `astryx experimental theme editor show <name> --png` (takes pictures of real components) and open the PNGs it writes; a theme change is not done until you have looked at the pictures. In code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any raw <div>/<span>, imported .css/@apply, or hardcoded #hex/px with the component or a token.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
