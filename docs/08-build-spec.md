# 08 Build spec: NestKeep

> **Status, 29 December 2026:** the safety fixes that need no database change are done. Where this file says what the code does "today", it means the code before those fixes; the [README](../README.md) says what is built now. Features that need new tables are not built yet.

This turns [07-deep-research.md](07-deep-research.md) into work. Source links and access dates are in 07. Numbers marked (estimate) are our starting values and should sit in one place in the code.

Rules for every feature:

- Money is integer paise. The server works out every total. Dates are Indian calendar days.
- Database changes only add. No column or row is removed.
- No payment gateway and no WhatsApp provider exist. Money is UPI, cash or bank, confirmed by staff. Messages are `wa.me` links that a person taps.
- The app never says "sent" or "paid" unless a person confirmed it.

## Gap table

| # | Need | Evidence | What our code does today | Gap | Priority |
|---|---|---|---|---|---|
| 1 | Record only deposit money that came in | [Where money leaks](07-deep-research.md#where-money-leaks) | `moveIn` in `src/server/store/tenancy.ts` sets `depositPaid` to the full deposit; the API never passes another value | False deposit held; refunds of money never taken | Must |
| 2 | Keep no full Aadhaar; delete on time; say true things | [ID documents and privacy](07-deep-research.md#id-documents-and-privacy) | `addDocument` stores the whole file; no delete job; `JoinForm.tsx` and the visitor notice promise deletion | Legal and trust risk | Must |
| 3 | Bring in rooms, residents, dues, deposits | [The first hour](07-deep-research.md#the-first-hour) | One room or bed at a time in `inventory.ts`; residents only through the QR form | No import; no opening balance | Must |
| 4 | Part months, advances, other charges | Same | `ensureInvoices` in `store/rent.ts` bills full rent, one column; `checkPayment` refuses more than the balance | Mid-month move-in or out is wrong | Must |
| 5 | Numbered receipts; fix mistakes; warden takes cash | [Who does what](07-deep-research.md#who-does-what) | Receipt is a text in `outbox`; no void; `api/staff/rent` is owner only | No proof, no control | Must |
| 6 | Invoices and reminders without someone clicking | Same | No scheduled job in `wrangler.jsonc`; invoices appear only when a screen is opened, and only for this month | Missed months, no reminders | Must |
| 7 | Reminders that reach people | [Where we can win](07-deep-research.md#where-we-can-win) | `adapters/messaging.ts` writes `sent` rows to `outbox`; nothing leaves. Resident links are delivered the same way | The core promise does not work | Must |
| 8 | Notice with proof; fair exit; refund tracked | [What owners say](07-deep-research.md#what-owners-say) 9 to 11 | `giveNotice`, `settleDeposit`: no receipt, one deduction box in the UI, no refund record; deductions beyond the deposit are not collected | Disputes | Must |
| 9 | Book a bed that is on notice | [Season](07-deep-research.md#season) | `moveIn` refuses any bed with a tenancy not ended | Empty days between residents | Must |
| 10 | Electricity from meters | Quotes 12 to 14 | None | A main monthly bill is done on paper | Must |
| 11 | Occupant register and police packet | [Police verification](07-deep-research.md#police-verification-and-licensing) | `residents` has a status and reference only; no permanent address, date of birth or export | Cannot produce the record | Must |
| 12 | Under-18 residents | [ID documents](07-deep-research.md#id-documents-and-privacy) | No date of birth or guardian | No parent consent | Should |
| 13 | Complaints with photo and resident confirm | Quote 15 | `tickets.ts`: no photo; staff close alone | Owner cannot show the fix | Should |
| 14 | Food plan per resident; guest plates | [A day](07-deep-research.md#a-day-in-the-business) | `meals.ts` counts every resident; opt-out only | Count wrong for residents without food | Should |
| 15 | Visitor approval and overnight stay | Delhi draft, Bengaluru order | `visitors.ts` logs and tells the host; anyone can type any room | Weak gate record | Should |
| 16 | Move a resident to another bed | (estimate) common in PGs | None | Must fake an exit | Should |
| 17 | Gateway, Autopay, lead page, e-sign, expenses | [Competitors](07-deep-research.md#competitors) | None | Rivals list them | Later |

## Build next

Order matters. Features 1 and 2 come before any real resident data.
### 1. Safe records and true promises

**Story:** As an owner, I can show that I hold no ID I should not and no money I did not get.

**Rules:**
- Move-in asks "Deposit received now" (default ₹0). Each receipt of deposit is its own record.
- Aadhaar: keep last four digits only. Upload of an Aadhaar file asks the user to cover the first eight digits on the phone before saving, with a crop-and-black-box step, and a tick "first 8 digits are hidden". Refuse a PDF for Aadhaar.
- Offer another ID. Never require Aadhaar.
- Existing Aadhaar files are listed for the owner to re-mask or delete.
- A daily job deletes files past `retention_until` (exit plus 180 days, estimate) and visitor rows older than 90 days, as the notice says.
- Rewrite the move-in notice to match what happens.
- View of any ID file is logged.

**Data:** new `deposit_entries` (id, org_id, tenancy_id, kind `received|adjusted|refunded`, amount_paise, mode, reference, on_date, recorded_by, created_at, voided_at). Add `resident_documents.masked_confirmed_at`, `deleted_at`; new `access_log` (id, org_id, staff_id, document_id, at). **Screens:** move-in sheet, document upload, "Documents to fix" list.

**Acceptance checks:**
1. A move-in with no deposit amount shows deposit held ₹0.
2. An Aadhaar PDF upload is refused; an image without the tick is refused.
3. After the job runs, a file past its date cannot be fetched and the row shows when it was deleted.
4. A visitor row 91 days old is gone; one 89 days old stays.

### 2. Setup and import

**Story:** As an owner, I paste my Excel sheet and see tonight's true bed board and dues.

**Import format:** CSV or pasted cells, one row per bed, up to 600 rows (estimate).

| Column | Needed | Notes |
|---|---|---|
| property, room, bed | Yes | Creates what is missing |
| floor | No | Default 0 |
| bed_rent | Yes | Rupees |
| name, mobile | No | Both blank means vacant |
| join_date | If a name | DD-MM-YYYY or YYYY-MM-DD, day first |
| rent | No | Default bed_rent |
| deposit_agreed, deposit_held | No | Default 0 |
| dues_now | No | Becomes one "Opening balance" charge, no late fee |
| advance_now | No | Becomes resident credit |
| food | No | yes or no |
| notice_date | No | Sets notice status |

**Rules:** preview before save; each row is Ready, Needs fixing or Already here. Running the same file twice creates nothing new. Imported residents get no message and no consent is assumed. Also: add rooms in bulk ("101 to 112, 3 beds, ₹8,000"), add a warden or cook by phone, and export everything as CSV at any time on every plan.

**Data:** add `tenancies.source`; new `import_runs` (id, org_id, rows_ok, rows_failed, created_by, created_at).

**Acceptance checks:**
1. A 60 bed file with 50 residents gives 60 beds, 50 tenancies and dues equal to the file's total.
2. A second run changes nothing.
3. A row with an 8 digit mobile is rejected with its line number; the others import.
4. A warden cannot run an import.

### 3. A rent ledger that fits a real month

**Story:** As a warden, I take any payment and hand over a numbered receipt.

**Rules:**
- A bill has lines: rent, food, electricity, deposit, opening balance, other, discount. Total is the sum of lines plus late fee.
- Billing cycle per property: calendar month (default) or joining date.
- Part month (calendar cycle): `rent x days stayed / days in month`, rounded to the rupee (estimate). Move-in and move-out days both count. Owner may choose full month instead. Joining-date cycle bills full periods, then per day at exit.
- Rent or food change takes effect from the next bill.
- Late fee: keep current rule (grace 2 days, ₹50 a day, cap ₹1,000, estimate). It applies to rent lines only, and stops on the date the rent is paid.
- Payments clear the oldest bill first: rent, then other lines, then late fee. Extra money becomes credit and is used on the next bill.
- Receipt number per property and financial year, no gaps, for example `HSR/26-27/0042`. A wrong entry is voided with a reason, never edited.
- Warden may record a payment; only the owner may void, discount or waive.
- A daily job creates due bills and catches up missed months.
- GST: nothing is added unless a GSTIN is set. Show a note "may be taxable, ask your accountant" when a resident's monthly charges pass ₹20,000 or the planned stay is under 90 days. Food stays a separate line.

**Data:** new `invoice_lines` (id, org_id, invoice_id, kind, label, amount_paise, meta, created_at); new `receipts` (id, org_id, property_id, number, payment_id, created_at); add `payments.voided_at`, `void_reason`, `resident_id`; new `payment_allocations`; add `properties.cycle`, `prorate`, `receipt_prefix`; add `orgs.gstin`. Old invoices with no lines read `invoices.rent` as one rent line. **Screens:** resident ledger, take payment, printable receipt page with a share link, day's collection by person and mode.

**Acceptance checks:**
1. Join on 21 April at ₹9,000: April bill is ₹3,000.
2. A payment of ₹20,000 against ₹9,000 leaves ₹11,000 credit, used on the next bill.
3. Two payments at once get two different, consecutive numbers.
4. Voiding a payment reopens the balance and keeps the receipt marked void.
5. Running the daily job twice creates one bill per stay per period.

### 4. Today screen and honest collection

**Story:** As an owner, I clear the morning's reminders in five minutes with no WhatsApp API.

**Rules:**
- Today lists: due soon, due today, overdue, "resident says paid", move-ins, move-outs, open complaints.
- Each reminder is a `wa.me` link with the amount, the resident page link and a UPI link. States: not opened, opened by a person at a time. Never "sent" or "delivered".
- Stages stay at -3, 0, +3, +7 days. At most one reminder a day per resident. None between 9 pm and 9 am (estimate).
- Resident page: itemised bill, UPI button, and "I have paid" with UTR number and optional screenshot. Staff confirm or reject. Only confirmation creates a payment. Claims do not stop the late fee date: a confirmed claim is dated when the resident paid.
- One reused UTR is flagged.
- Join form result and "my link" show a `wa.me` button for staff to deliver the link. Never show another person's link on a public page.

**Data:** new `message_taps` (id, org_id, resident_id, template, staff_id, at); new `payment_claims` (id, org_id, resident_id, amount_paise, utr, file_ref, status, created_at, decided_by, decided_at).

**Acceptance checks:**
1. A claim alone does not lower the balance.
2. Confirming a claim creates one payment and one receipt; confirming again fails.
3. No screen shows "sent" for a `wa.me` reminder.
4. A resident without service consent has no reminder link.

### 5. Notice, exit and deposit statement

**Story:** As a resident and an owner, we both see the same dated record of notice and money.

**Rules:**
- Notice given in the app, or recorded by staff with the date it was really given (WhatsApp, spoken) and who recorded it. Resident gets a reference number and can see it.
- Default notice 30 days. Short notice charge is owner's choice: none (default), per day for missing days, or a fixed amount. It must be in the rules the resident accepted.
- Move-in checklist (bed, mattress, key, cupboard, photos) that the resident confirms. Exit uses the same list.
- Exit: final part-month rent, final meter reading, unpaid bills, then deductions. Each deduction has a label, amount and optional photo.
- The result is refund or amount still owed. An amount owed becomes a bill line, so it is not lost.
- Refund has a due date (7 days, estimate) and is closed by recording mode and reference. Overdue refunds show on Today.
- Resident may mark "I disagree" with a note. It does not block, but stays on the statement.
- Exit date can be any past date back to the last bill, or a future date.
- A bed on notice can be reserved for a new resident from the day after the exit date.
- Room change: end one bed and start another on a date; deposit and balance move; no settlement.
- A warning shows when deposit passes 3 months' rent in Delhi (draft rule).

**Data:** add `tenancies.notice_source`, `notice_recorded_by`, `notice_ref`, `refund_due_on`; new `settlement_items`; new `checklist_items` (tenancy_id, phase `in|out`, label, ok, photo_ref, confirmed_at).

**Acceptance checks:**
1. A second resident can reserve a noticed bed from exit date plus one, and not earlier.
2. Deposit ₹5,000, dues ₹4,000, deductions ₹2,500: refund ₹0 and an open ₹1,500 line.
3. A refund is not shown as paid until a reference or "cash" is recorded.
4. The statement page matches the ledger and cannot be edited after it is closed; a correction adds a new line.

### 6. Electricity meters

**Story:** As a resident, I can check my share from the meter photo.

**Rules:**
- One meter per room or per group of rooms. Monthly reading with date and photo.
- Amount = `(closing - opening - free units) x rate`, never below zero.
- Rate is entered by the owner from the power bill. Show "charge only what the supplier charges; check your state rule".
- Split by days each resident stayed in the period. Vacant bed days are the owner's cost (estimate; a setting can share them among those present).
- Paise left over go to the largest remainders so lines add up exactly.
- Closing below opening is refused unless "meter replaced" with the old final and new start.
- A reading used on a paid bill cannot change; correct with an adjustment line.

**Data:** new `meters` (id, org_id, property_id, label, free_units, rate_paise); `meter_rooms`; `meter_readings` (id, meter_id, on_date, value, photo_ref, taken_by). **Screens:** walk-round entry on a phone, floor by floor; review then add to bills; resident breakdown.

**Acceptance checks:**
1. 100 units at ₹9 split between 30 days and 15 days gives ₹600 and ₹300.
2. Shares always add to the room total.
3. A lower closing reading fails without "meter replaced".
4. Running the review twice does not bill twice.

### 7. Occupant register and police packet

**Story:** As an owner, when police or an inspector ask, I print the list in a minute.

**Rules:**
- Add permanent address, date of birth, ID type and last four digits, arrival date, photo. Ask on the move-in form; staff can fill later.
- Under 18: guardian name, phone and consent with date before any ID upload.
- Register export (CSV and print) for a date range: name, bed, ID type, masked number, permanent address, phone, emergency contact, in date, out date, verification status.
- Per resident one printable packet. City notes link the official portal. No auto-submit.
- Foreign residents are flagged "Form C needed".
- Staff (cook, guard, cleaner) have the same verification status.
- Property holds licence numbers with expiry (trade, fire, FSSAI) and reminds 30 days before.

**Data:** add `residents.permanent_address`, `dob`, `guardian_name`, `guardian_phone`, `guardian_consent_at`, `nationality`; new `property_licences`; new `staff_checks`.

**Acceptance checks:**
1. The register for a date includes a resident who left the day after and excludes one who arrived the day after.
2. No export holds a full Aadhaar number.
3. A 17 year old cannot have an ID uploaded before consent.
4. A warden can print a packet and cannot export the whole register.

### 8. Complaints, meals and gate

**Story:** As a warden, I close work with proof and give the cook one number.

**Rules:**
- Complaint takes up to 2 photos. "Resolved" asks the resident to confirm; no answer in 48 hours closes it (estimate). "Not fixed" reopens. Keep current target hours.
- Food on or off per stay. Count = food residents present, minus opt-outs, plus guest plates. Keep current cut-offs. No rent credit for skipped meals.
- Count freezes at the cut-off and shows on a cook screen with no personal data.
- Visitor from the gate is "waiting" until staff or host marks allowed. Overnight needs staff approval.

**Data:** new `ticket_photos`; add `tickets.confirmed_at`, `reopen_count`; add `tenancies.food`; new `guest_meals`; add `visitors.status`, `approved_by`, `overnight`.

**Acceptance checks:**
1. A resident with food off is not counted.
2. An opt-out after the cut-off is refused.
3. A reopened complaint keeps its first opened time.
4. A visitor is not "allowed" without a staff or host action.

## First-hour setup for a real business

| Step | Action | Default |
|---|---|---|
| 1 | Business name, payee name, UPI ID, test ₹1 from own phone | None |
| 2 | Property: name, city, boys, girls or mixed, food | Food on |
| 3 | Rooms in bulk or import | 3 beds a room (estimate) |
| 4 | Rent by sharing type | Single ₹12,000, double ₹9,000, triple ₹7,500 (estimate, owner must edit) |
| 5 | Deposit | 1 month's rent (estimate) |
| 6 | Billing | Calendar month, due day 5, per-day part months (estimate) |
| 7 | Late fee | Off until the owner turns it on; then 2 grace days, ₹50 a day, cap ₹1,000 (estimate) |
| 8 | Notice | 30 days, no short-notice charge (estimate) |
| 9 | Meals and cut-offs | Breakfast 8 to 10 am, lunch 1 to 2 pm, dinner 8 to 10 pm (estimate); cut-offs as in code: 10 pm before, 9 am, 4 pm |
| 10 | Meters | Rate empty, owner types it from the bill |
| 11 | Complaint types and target hours | As in `src/domain/tickets.ts` |
| 12 | Staff | Warden and cook by phone number |
| 13 | Print QR sheet: each room, gate, dining table, join form | One A4 page set |
| 14 | Share each resident's link by `wa.me` | Staff tap one by one |

Finish screen: beds filled and vacant, dues today, deposit held, residents missing ID.

## Needed from the shared foundation

- A daily scheduled job runner that walks every business.
- Staff invites with owner, manager, warden, cook roles, and limits by property.
- Private file storage with delete, for ID, meter and checklist photos.
- Plan limits counted in beds, with read-only access and free export after a plan ends.
- Public-page rate limits that work across servers. Ours are in memory per instance.

## Not now

| Left out | Why |
|---|---|
| Payment gateway and UPI Autopay | No account yet; feature 4 works without it |
| WhatsApp Business API and bots | No provider yet |
| Online Aadhaar eKYC or DigiLocker | Needs registration; offline rules first |
| Automatic police portal filing | Portals differ and need the owner's login |
| Vacancy lead page and listings | Fill the money gaps first |
| E-sign and e-stamp agreements | Paid provider; rivals already have it |
| Expense, salary and petty cash books | Wanted, but not why residents or owners fight |
| Biometric gate and attendance | Hardware, privacy risk |
| Nightly guests | Different tax and flow |
| Laundry, rewards, referrals, deposit insurance, GST returns | No evidence of need; we only flag and export |
