# NestKeep

**Tagline:** Full beds, rent on time, zero chasing.

**Live product URL:** <https://nestkeep.craftlayer.store> · Support: nestkeep@craftlayer.store · General: hello@craftlayer.store

**Status:** MVP, demo data, simulated messaging and payments. Every name, phone number and UPI ID in the demo is fictional.

**What is simulated:** no WhatsApp, SMS or payment provider is connected.

- Messages are written to an outbox as "Prepared, not sent". Nobody receives them, and nothing reads replies.
- One-time codes reach nobody, so only the demo business, whose codes show on screen, can sign in.
- UPI links open the payer's own UPI app. NestKeep does not see the payment: a rent or deposit amount counts only after staff record it.
- There is no scheduler. Reminders are prepared when the owner taps a button, and old ID files are deleted when staff open the app.

The next paragraph and the feature table describe the full plan. [Built vs planned](#features-built-vs-planned) says what exists today.

NestKeep runs the daily business of PGs, hostels and co-living operators in India (20–500 beds). Rent is collected by UPI Autopay and payment links with automatic reminders and late fees. A QR code in every room and common area lets residents raise complaints and maintenance tickets, see the food menu and opt out of meals (so the kitchen cooks less and wastes less), and log visitors. Owners get bed-level vacancy, KYC and police-verification records, electricity sub-meter billing, notice-period and deposit tracking, and a lead page that fills empty beds.

## Who it is for

| Segment | Size | Why they buy |
|---|---|---|
| Owner-run PGs (boys, girls, mixed) | 20–150 beds, 1–3 buildings | Rent chasing on WhatsApp, food waste, verification paperwork |
| Student hostels near colleges and coaching hubs | 50–400 beds | Parents want safety records; seasonal vacancy |
| Small co-living operators | 100–500 beds, 3–15 properties | Need one dashboard across properties; staff accountability |

India-first: Bengaluru, Hyderabad, Pune, NCR, Chennai, Mumbai, Kota, Indore, Jaipur, Chandigarh. Global-ready later for hostels and shared housing in the Gulf and Southeast Asia.

## Top features

| Priority | Feature | Metric it moves |
|---|---|---|
| P0 | Rent collection: UPI Autopay, payment links, auto reminders, late fees, receipts | Revenue (owner cash on time), retention |
| P0 | Bed board: occupied, vacant, notice, reserved, per bed | Revenue (occupancy), activation |
| P0 | Room QR: complaints and maintenance tickets with SLA | Retention (resident satisfaction) |
| P0 | Tenant onboarding: digital form, KYC upload, consent, police-verification packet | Activation, compliance |
| P1 | Food menu and meal opt-out by QR | Revenue (food cost saved) |
| P1 | Electricity sub-meter billing per room | Revenue (recovered cost) |
| P1 | Notice period and deposit settlement tracker | Retention, trust |
| P1 | Visitor log by QR | Compliance, parent trust |
| P1 | Vacancy lead page and lead inbox | Acquisition of residents |
| P2 | Multi-property roles, accounting export, resident referral rewards | Expansion |

## Pricing (summary)

| Plan | INR | USD | For |
|---|---|---|---|
| Rent | ₹20 per bed per month (minimum ₹499) | $0.23 per bed | Rent collection, reminders, bed board, QR complaints |
| Pro (recommended) | ₹35 per bed per month (minimum ₹1,199) | $0.40 per bed | Adds KYC and verification, food opt-out, electricity billing, visitor log, notice and deposits, lead page |
| Operator | ₹30 per bed per month, 300+ beds, annual | $0.34 per bed | Multi-property, roles, exports, priority support |

Annual billing: 2 months free. KYC verification and WhatsApp messages billed per use. USD at ₹88 per USD (estimate). Full model: [05-pricing-and-revenue.md](docs/05-pricing-and-revenue.md).

## Why now

- Organised co-living is about 0.3 million beds against 6.6 million beds of organised demand in 2025 (Colliers, via [Tribune India](https://www.tribuneindia.com/news/business/indias-co-living-market-inventory-set-at-1-million-beds-by-2030-colliers), accessed 2026-11-24). The gap is filled by owner-run PGs that run on WhatsApp and notebooks.
- City crackdowns: a Bengaluru audit found 3,597 of 5,480 PGs operating without licences ([OneIndia](https://www.oneindia.com/bengaluru/bengaluru-pg-audit-finds-3-597-facilities-operating-without-licences-east-tops-list-8243241.html), accessed 2026-11-24), and Delhi has proposed PG licences with police verification ([The Hans India](https://www.thehansindia.com/news/cities/new-delhi/delhi-plans-pg-regulation-bill-with-licences-police-clearance-and-public-registry-1119952), accessed 2026-11-24). Records are becoming mandatory.
- DPDP Rules 2025 (notified 14 November 2025) make a drawer full of Aadhaar photocopies a liability ([PIB](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf), accessed 2026-11-24).

## How to run

Needs Node.js 20.9+ and pnpm 11 (`corepack enable`).

```bash
pnpm install
cp .env.example .env        # set APP_URL to the port you use, and SESSION_SECRET
pnpm dev                    # http://localhost:3000 (next dev --webpack)
```

- The database is PGlite, a file at `./.data/pglite`. It migrates and seeds the demo business on first start. Set `DATABASE_URL` to use a real Postgres instead.
- `pnpm db:seed` seeds the demo business if it is missing (safe to run twice); `pnpm db:seed -- --reset` deletes and re-creates it. Owners can also reset it from **Settings**.
- `pnpm db:migrate` applies the committed SQL migrations to `DATABASE_URL`.
- KYC files go to `./.data/uploads`, encrypted with AES-256-GCM (key from `KYC_KEY` or `SESSION_SECRET`). Resetting the demo deletes the demo's files too.
- QR codes and WhatsApp links use `APP_URL` (`https://nestkeep.craftlayer.store` in production, `http://localhost:31NN` in dev).
- Checks: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`, then `pnpm exec astryx doctor --built .next`.
- `pnpm db:generate` writes a new SQL migration after a schema change (`src/server/db/migrations`, committed).

## Deploy (Cloudflare Workers)

Production runs on Cloudflare Workers via [OpenNext](https://opennext.js.org/cloudflare) at `https://nestkeep.craftlayer.store`. Config: [`wrangler.jsonc`](wrangler.jsonc), [`open-next.config.ts`](open-next.config.ts).

```bash
DATABASE_URL=postgres://... pnpm db:migrate   # apply committed migrations (Neon)
DATABASE_URL=postgres://... pnpm db:seed      # seed the demo business, idempotent
pnpm cf:build                                 # OpenNext build into .open-next/
pnpm cf:preview                               # build and run locally in workerd
pnpm cf:deploy                                # build and deploy
pnpm cf-typegen                               # regenerate cloudflare-env.d.ts
```

| Kind | Name | Purpose |
|---|---|---|
| Binding | `HYPERDRIVE` | Postgres (Neon) via Hyperdrive. A `pg` pool is created per request. Replace `REPLACE_WITH_HYPERDRIVE_ID` in `wrangler.jsonc` |
| Binding | `UPLOADS` | R2 bucket `craftlayer-uploads`. KYC files, AES-256-GCM encrypted, keys under `nestkeep/`. Served only through staff-authorised routes |
| Binding | `ASSETS` | Static assets from `.open-next/assets` |
| Binding | `WORKER_SELF_REFERENCE` | Service binding to itself (OpenNext) |
| Var | `APP_URL` | `https://nestkeep.craftlayer.store`, used in QR codes and WhatsApp links |
| Var | `DEMO_MODE` | `1` shows OTPs on screen, for staff of the demo business only. Without it nobody can sign in to the live demo |
| Secret | `SESSION_SECRET` | Required, 16+ characters. Signs session cookies; KYC key fallback |
| Secret | `KYC_KEY` | Recommended. Key source for KYC file encryption. Must never change once files exist |

On Workers the app does not migrate or seed at runtime, writes nothing to the filesystem, and never loads PGlite (the Cloudflare build aliases it away). Rate limits are in memory per isolate and keyed by `cf-connecting-ip`; `x-forwarded-for` is used only when that header is missing (local runs).

## Demo walkthrough

| Step | Where | What happens |
|---|---|---|
| 1 | `/` | Landing page with "Try the demo" and links to a demo room QR, move-in form and gate QR |
| 2 | `/login` | Owner `+91 99000 11111` (Ramesh Gowda) or warden `+91 99000 22222` (Lakshmi Nair). The OTP is shown on screen, labelled demo |
| 3 | `/app` | Owner dashboard: occupancy, rent collected vs due, overdue, defaulters, open complaints and SLA breaches, notices, deposits held and still due, police verification, WhatsApp stats. "Run today's jobs" prepares due reminders and the owner digest (simulated, not sent) |
| 4 | `/app/beds` | Vacancy board per property and room: occupied, on notice, reserved, vacant, blocked. Assign an applicant to a vacant bed and type the deposit received now (₹0 unless you change it); the rest shows as due |
| 5 | `/app/rent` | Monthly ledger: due dates, late fees (per-day after grace, capped), part payments, waive fee, UPI intent link, remind |
| 6 | `/app/residents/<id>` | Details, KYC upload (last 4 characters of the ID number, encrypted file, no Aadhaar files), delete a document, police verification status, deposit received and due, notice, deposit settlement, ledger, consent history |
| 7 | `/q/<token>` | Room or common-area QR (from `/app/qr`): raise a complaint, today's menu, visitor sign-in, ask for my resident link (prepared in the outbox) |
| 8 | `/join/<token>` | Move-in form with house rules, privacy notice and two separate, unticked WhatsApp consents. A number that is already saved keeps its details and consent, and gets no link back |
| 9 | `/r/<token>` | Resident page (private link, opened from the resident's page in the staff app): pay by UPI, see the deposit received, skip meals before the cut-off, complaints, give notice, change consent |
| 10 | `/app/tickets`, `/app/meals`, `/app/visitors` | Warden screens: complaint queue with status and assignee, kitchen headcount and menu, visitor log with check-out |
| 11 | `/app/messages` | Simulated WhatsApp outbox; prepare an offer (only for opted-in residents; the rest show as skipped) |
| 12 | `/app/qr`, `/app/settings` | Printable QR sheet; rent rules, UPI ID, properties, rooms, beds; demo reset |

## Features: built vs planned

| Feature | Plan | State |
|---|---|---|
| Property, room, bed setup | P0 | Built (forms; Excel import planned) |
| Bed board | P0 | Built |
| Rent ledger and invoices, partial payments, receipts | P0 | Built (receipts are prepared WhatsApp messages, not sent) |
| UPI payment links | P0 | Built as UPI intent links to the owner's VPA. Autopay mandates planned (needs a gateway) |
| Auto reminders (-3, 0, +3, +7 days) and late fees | P0 | Built as prepared messages, one per invoice and stage, when the owner runs them. Nothing is sent. Owner can waive the fee |
| Room QR complaints with SLA and status | P0 | Built (photo upload and resident rating planned) |
| Tenant onboarding, KYC vault, consent records | P0 | Built. No Aadhaar files. ID files are deleted 180 days after move-out (365 days after upload if the person never moves in), the next time staff open the app |
| Police-verification packet | P0 | Status tracking built; pre-filled state PDF planned |
| Owner dashboard and WhatsApp daily digest | P0 | Built (digest prepared, not sent) |
| Food menu and meal opt-out with kitchen headcount | P1 | Built |
| Notice period and deposit settlement | P1 | Built. One running total of deposit received per stay; a dated entry per receipt is planned |
| Visitor log by QR | P1 | Built (host approval and automatic deletion of old entries planned) |
| Electricity sub-meter billing, vacancy lead page, rent agreement e-sign, referral rewards | P1 | Planned |
| Multi-property roles, accounting export, expenses, DigiLocker | P2 | Planned |

Integrations are adapters: WhatsApp (`src/server/adapters/messaging.ts`) writes to an `outbox` table; payments (`adapters/payments.ts`) build `upi://pay` links; documents (`adapters/storage.ts`) are AES-256-GCM encrypted files on local disk, or in R2 on Cloudflare Workers. No real API keys and no third-party network calls.

## Built on the shared core

QR engine, public pages, payments (Razorpay/UPI and Autopay), CRM, WhatsApp messaging, staff app, analytics and onboarding wizard come from [`core/`](https://github.com/craftLayer-studio/craftlayer-core/blob/main/README.md). NestKeep adds: property, room and bed inventory; tenancy ledger; KYC vault and verification packet; meal plan and opt-out; meter readings; visitor log; notice and deposit settlement.

## Documents

| Doc | Contents |
|---|---|
| [AGENTS.md](AGENTS.md) | Brief for AI agents: glossary, decisions, open questions |
| [01-product-plan.md](docs/01-product-plan.md) | Vision, ICP, personas, journeys, features P0–P2, data model, MVP scope |
| [02-problems-and-benefits.md](docs/02-problems-and-benefits.md) | Problem, solution, benefit per stakeholder |
| [03-pros-cons-risks.md](docs/03-pros-cons-risks.md) | Pros, cons, risks, mitigations, kill criteria |
| [04-market-research.md](docs/04-market-research.md) | Market size, competitors, pricing benchmarks, regulation, sources |
| [05-pricing-and-revenue.md](docs/05-pricing-and-revenue.md) | Tiers, add-ons, unit economics, 12-month scenarios |
| [06-go-to-market-and-onboarding.md](docs/06-go-to-market-and-onboarding.md) | First 10 customers, sales script, onboarding checklist, retention |

## Licence

Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). Personal, educational, research and non-profit use is free. **Any commercial use requires a paid licence or written permission from CraftLayer Studio.** See [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).

Part of the [CraftLayer Products](https://github.com/craftLayer-studio/craftlayer-products) portfolio.
