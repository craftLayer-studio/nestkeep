# 07 Deep research: NestKeep

Who this is for: whoever decides what gets built next. It covers PGs, hostels and small co-living operators in India with 20 to 300 beds. The build list that follows from it is in [08-build-spec.md](08-build-spec.md).

How to read the evidence:

- Every link was accessed 2026-12-29.
- "(snippet only)" means we saw the claim in a search result and did not open the page. Treat it as weaker.
- "(vendor)" means the source sells PG software or runs PGs, so it has a reason to say it.
- "(estimate)" means our own judgement, with the reason given.
- We spoke to no owners and no wardens. The voices here are public app store reviews.

## What we learned in ten lines

1. PG software got very cheap. One rival charges ₹159 a month flat for unlimited beds and has a free plan. Our Pro minimum is ₹1,199 ([Competitors](#competitors)).
2. Rent, reminders, QR self-onboarding, meter splitting and notice tracking are now table stakes. Several rivals list all of them.
3. The loudest complaint from residents is the deposit. They say notice "was not submitted", deductions are unexplained and refunds are late.
4. Electricity is the second money fight. Residents do not trust a number they cannot check.
5. Our ledger cannot run a real month. It bills only rent, always a full month, with no advance, no meter line and no receipt number.
6. Our code records every deposit as received at move-in, even if no money came. This must be fixed first.
7. We promise "only a masked Aadhaar number is kept". We store the whole uploaded image. Nothing deletes old files.
8. A Bengaluru High Court order of September 2026 expects occupant records with ID proof, permanent address, emergency contact and in and out times. We have no permanent address field.
9. PG stay is exempt from GST up to ₹20,000 per person per month when the stay is at least 90 days. Some owners still refuse UPI out of GST fear.
10. Owners fear losing their data if they stop paying. A free, full export is a cheap way to win trust.

## A day in the business

### Who does what

| Time | What happens | Who | Tool today |
|---|---|---|---|
| 6 am to 10 am | Geyser and water complaints, breakfast, residents leave | Cook, cleaner, warden | Calls, WhatsApp group |
| 10 am to 4 pm | Repairs, shopping, room visits from new enquiries, bank work | Owner or manager | Phone, notebook |
| 4 pm to 8 pm | Residents return, payments trickle in, dinner count | Warden, cook | Screenshots, guess |
| 8 pm to 11 pm | Dinner, gate closing, visitors, who is still out | Warden, guard | Paper register |
| 1st to 10th of the month | Rent chasing, meter reading, settlement for leavers | Owner | Excel, calculator, WhatsApp |

The timings are an (estimate) from the duties below. Confirm them with real wardens.

- Warden job posts list occupancy and attendance, incident logs, statutory registers, and often supervision of mess and staff. Listed pay ranges from about ₹15,000 to ₹39,000 a month ([Indeed listings](https://in.indeed.com/Hostel-Warden-jobs), snippet only).
- One resident says a food buffet had a 2 hour window but food finished in 30 to 60 minutes ([Stanza Living review](https://apps.apple.com/in/app/id1346189523), 2026-10-06). Getting the plate count right matters both ways.

### Paper registers an owner keeps

| Register | Why | What goes wrong |
|---|---|---|
| Admission forms with ID copies | Police, disputes | Lost, or a drawer full of Aadhaar photocopies |
| Rent diary | Who paid | "sometimes I forget who paid and who not" ([RentOk review](https://apps.apple.com/in/app/id6553993616), 2026-09-08) |
| Visitor book | Safety, police | Unreadable, not filled at night |
| Meter readings | Electricity share | No photo, so every bill is argued |
| Deposit and notice notes | Exit | Told on WhatsApp, denied later |

### Where money leaks

| Leak | Evidence | What stops it |
|---|---|---|
| Rent forgotten or late | "I used to run behind every student for rent" ([review](https://apps.apple.com/in/app/id6553993616), 2026-09-08) | A daily due list with one tap reminders |
| Electricity under-recovered or disputed | Reviews below | Reading with photo, split by days stayed |
| Empty beds between residents | Owners in Marathahalli, Whitefield and Electronic City reported 30% to 50% lower occupancy in 2025 ([The Better India](https://thebetterindia.com/447913/bengaluru-pg-crisis-bbmp-layoffs), snippet only) | Book the next resident against a bed that is on notice |
| Deposit paid out or kept wrongly | Reviews below | Recorded receipts and an itemised statement |
| Deposit never collected | Our code assumes it was (see gap table in 08) | Record deposit as a payment |

The 15% to 20% "leakage" figure in docs 02 is a vendor estimate. We found nothing independent to support it.

### Season

- Pune, June 2026: "Most Hostels Are Full" as colleges open ([Punekar News](https://www.punekarnews.in/most-hostels-are-full-pune-students-face-accommodation-crisis-ahead-of-admissions/)). The report puts private student hostels there at about 1,000.
- Kota, late 2025: the hostel association said occupancy was down to 40% to 50% ([ThePrint](https://theprint.in/india/drop-in-student-numbers-impact-kotas-coaching-hostel-industry/2393669), snippet only).
- Peak move-in is June to August in student towns (estimate, from the college year). Demand differs sharply by city.

### The monthly cycle

| When | Event | What owners have to decide | What our code does |
|---|---|---|---|
| Any day | Move-in mid-month | Full month or per day; deposit now or later | Full month, due on the join date. Deposit assumed received |
| 1st to due day | Rent due | One date for all, or each resident's join date | One due day, 1 to 28, for the whole business |
| Any day | Part payment or advance | Which bill it clears; what to do with extra | Part payment works. Extra money is refused |
| After grace | Late fee | Per day, flat or none; who may waive | Per day with grace and cap; owner can waive |
| Month end | Meter reading | Rate, free units, split by head or by days | Nothing |
| Every meal | Skip or guest plate | Cut-off; whether skipping earns money back | Opt-out with cut-off; no guests, no food plan |
| Any day | Notice | When it counts; charge for short notice | Today plus 30 days; no charge, no receipt |
| Exit day | Move-out mid-month | Full month or per day; final meter reading | The exit month is billed in full |
| After exit | Deposit | Deductions, refund date, proof | Refund figure only; no record that it was paid |

Rival feature lists show part and advance payments, late fees and splitting by days stayed as normal ([My PG Manager listing](https://play.google.com/store/apps/details?id=com.mypgmanager.system), vendor). We found no independent source on what most PGs do about part months, so the build spec makes it a setting (estimate).

### What our bed and rent code cannot handle

Checked in `src/server/store` and `src/server/db/schema.ts`.

- A bed on notice cannot be reserved for the next resident: `moveIn` refuses any stay that has not ended.
- A resident cannot change bed or room without a fake exit.
- One bill per stay per month holds one rent figure. No food, meter, opening due or discount line.
- A stay that passes its expected exit date without settlement gets no later bills.
- Bills are made only when someone opens a screen, and only for the current month. A move-in dated last month misses that month.
- Deductions larger than the deposit are shown once and never billed.
- There is no receipt number, no way to void a wrong payment, and only the owner can record cash.
- Exit is always dated today.

## Competitors

| Product | What it does | Price now | Free tier or trial | Setup | What is missing or weak |
|---|---|---|---|---|---|
| [RentOk](https://play.google.com/store/apps/details?id=net.eazypg.eazypgmanager) | UPI rent, reminders, late fees, Aadhaar eKYC, e-sign, food attendance, website | No public price. Listings show $1 or ₹50 per user ([Capterra](https://www.capterra.com/p/10006521/RentOk/), snippet only) | Sources conflict. One owner says the account was blocked to force a paid plan | Demo and onboarding by their team | Resident trust, KYC pop-up bugs. Play rating 4.1 from about 1,200 reviews |
| [My PG Manager](https://mypgmanager.com/pricing) | Rent, part and advance payments, meter split, agreements, visitors, attendance, voice entry | ₹159 a month flat; extra logins ₹29 | 30 day trial. Free plan for one property: rent, tenants, receipts, reminders | Excel or CSV import, free setup call | Electricity and team logins are paid. Play rating 4.8 from 62 reviews |
| [TrackMyPG](https://trackmypg.com/) | Rooms, invoices, meter split, tickets, nightly guests | ₹699, ₹999, ₹1,499 a month for 1, 3, 5 properties, plus GST | 7 day trial for ₹1. No free plan seen | Excel import | Team access not in the ₹699 plan |
| [Stayqa](https://www.itechguides.com/products/stayqa/) (third party listing, checked by them 21 Sep 2026) | Beds, dues, documents, maintenance, web portal | Free, ₹999, ₹2,499 a month | Free starter; 14 day trial. UPI collection needs ₹999 | Self serve | Web only. stayqa.com did not load for us |
| [Room Rover](https://harshad-salunke.github.io/room-rover/pricing.html) | Modules priced per bed | From ₹12 a bed; vendor says a full set is about ₹38 | Free onboarding | "live within 24 hours" (vendor) | Every extra is another charge. Empty beds are billed |
| [Get Your Stay](https://play.google.com/store/apps/details?id=com.manageyourpg.getyourstay) | Tenants, KYC, rent, expenses, reports | From ₹499 a month or ₹4,999 a year | 7 day trial | Self serve | Very few reviews |
| [Kipinn](https://www.capterra.in/software/1078725/Kipinn) | PG management | ₹30 a bed a month (price from docs 04; page blocked today) | None listed | Not known | Not re-checked |
| Zolo, Stanza Living, Colive | Operators with their own apps. They run or lease the building | Not software an owner can buy | Not relevant | Owner hands over the property | Resident reviews show billing and refund anger |
| WhatsApp, UPI, Excel, diary | Free | ₹0 | Everything | None | No ledger, no proof, no vacancy view |

What this means for us:

- We cannot win on price against ₹159. We can win on proof: the deposit, the meter and the notice.
- Do not charge for export. Do not lock data when a plan ends.

## What owners say

Owner reviews first. The RentOk owner app has a cluster of long five star reviews from September and October 2026 that name support staff. They may have been asked for, so weigh them less.

| # | Who | Quote | Source |
|---|---|---|---|
| 1 | Owner | "Before RentOk I used to run behind every student for rent, calling them again and again, sometimes fighting also." | [RentOk](https://apps.apple.com/in/app/id6553993616), 2026-09-08 |
| 2 | Owner | "I run 6 properties alone, without RentOk it was impossible to track rent of 90 beds. Now I just open app in morning and see who paid who not paid." | Same, 2026-09-10 |
| 3 | Owner | "tenant complains at 2am also, ticket gets created, staff assigned next morning. Before this, night complaints used to just get forgotten." | Same, 2026-09-09 |
| 4 | Owner | "Rent ok brings structure to work that used to live in my head and on scraps of paper." | Same, 2026-10-13 |
| 5 | Owner | "the expense management side still needs polish, particularly the petty cash module" | Same, 2026-09-11 |
| 6 | Owner | "they blocked my account to force me into buying a paid subscription. Because of this, I lost immediate access to my data." | [RentOk on Google Play](https://play.google.com/store/apps/details?id=net.eazypg.eazypgmanager), 2026-12-05 |
| 7 | Owner | "It’s a chargeable app. Not Affordable for small landlords." | [RentOk](https://apps.apple.com/in/app/id6553993616), 2026-01-12 |
| 8 | Owner | "once you added emergency contact of tenant from by owner they can change again that conta number you should give that option to owners only" | [My PG Manager](https://play.google.com/store/apps/details?id=com.mypgmanager.system), 2026-11-10 |
| 9 | Resident | "management is claiming that notice was not submitted on the 1st through the app and is refusing to refund my security deposit." | [RentOk](https://apps.apple.com/in/app/id6553993616), 2026-02-25 |
| 10 | Resident | "Cloud Nine 527A gurgao sector 39 – security deposit not refunded. Tenant record was hidden." | Same, 2025-11-21 |
| 11 | Resident | "My refund is pending since more than 50 days." | [Stanza Living](https://apps.apple.com/in/app/id1346189523), 2026-11-30 |
| 12 | Resident | "it’s not just rent, there’s onboarding fee, deposit, exit fee. Not just that, you’ve to recharge your electricity which they charge 15/unit and 10/unit in common places." | Same, 2026-11-06 |
| 13 | Resident | "My electricity consumption is so abnormal that when I’m not even at home it shows I have used 8-9 units" | Same, 2026-04-27 |
| 14 | Resident | "Promised ₹500/month electricity, but I’m getting slammed with ₹3000 bills" | [Colive](https://apps.apple.com/in/app/id1341694959), 2026-11-02 |
| 15 | Resident | "try to close the ticket without the tenant knowledge" | [Stanza Living](https://apps.apple.com/in/app/id1346189523), 2026-11-18 |
| 16 | Resident | "I must have \"successfully completed my eKYC\" and \"checked in\" at least 50 times by now" | [RentOk tenant app](https://apps.apple.com/in/app/id1498355410), 2025-12-18 |
| 17 | Resident | "I have already paid November gas bill then also you send link again." | Same, 2025-12-24 |
| 18 | Resident | "Too aggressive in reminders" | Same, 2025-12-05 |

The residents are not our buyers. They still decide whether the owner's records are believed.

## Rules and tax

### GST

| Point | Rule | Source |
|---|---|---|
| Exemption | "Supply of accommodation services having value of supply less than or equal to twenty thousand rupees per person per month provided that the accommodation service is supplied for a minimum continuous period of 90 days." Entry 12A, from 15 July 2024 | [Maharashtra gazette copy of Notification 4/2024](https://www.mahagst.gov.in/public/uploads/mvatservices/1768826785Notn.%20No.%2004.2024%20STR.pdf) |
| Home rental exemption | No longer covers hostels and PG | Same, Explanation 2 to entry 12 |
| After September 2025 | The exemption is unchanged | [FAQ reproduced on TaxGuru](https://taxguru.in/goods-and-service-tax/gst-hospitality-sector-57-faqs-gst-2-0-57th-gst-council.html) |
| Outside the exemption | Accommodation up to ₹7,500 a day is 5% without input credit from 22 September 2025 (snippet only). Whether a given PG is "accommodation" or "residential renting" must be decided first | Same FAQ |
| Food | Rulings conflict. A Kerala ruling treated hostel food as part of the package ([TaxGuru](https://taxguru.in/goods-and-service-tax/optional-student-hostel-stay-qualifies-gst-exemption-subject-rs-20-000-cap-90-day-stay-aar-kerala.html), snippet only). Rajasthan rulings treated a bundle as a mixed supply taxed at the higher rate ([Taxmann](https://taxmann.com/post/blog/hostel-accommodation-with-food-is-not-composite-supply-if-residents-can-get-food-elsewhere-aaar), snippet only) | Ask a CA |
| Owner behaviour | A viral Bengaluru PG notice demanded cash and added "12% GST" on online payment ([OneIndia](https://www.oneindia.com/bengaluru/bengaluru-pg-cash-only-rent-notice-goes-viral-online-payments-attract-12-gst-claim-sparks-debate-7827395.html)). The 12% is wrong for an exempt stay | Same |

What the product should do: never add GST for an unregistered owner. Warn when one person pays more than ₹20,000 a month or plans to stay under 90 days. Keep food as its own line so a CA can treat it.

### UPI cost

From 15 October 2026 there is a 0.4% merchant fee on person-to-merchant UPI above ₹2,000. Person-to-person is free, and small merchants receiving up to ₹1 lakh a month through UPI QR stay at zero ([Entrepreneur India](https://india.entrepreneur.com/?p=99679)). On ₹9,000 rent through a merchant account that is ₹36 (our arithmetic). Our plain UPI link to the owner's own ID should stay the default.

### Police verification and licensing

| Place | What applies | Source |
|---|---|---|
| Bengaluru | A PG trade licence with conditions (2024 BBMP order). High Court directions of September 2026: 70 sq ft per person, no beds in corridors or parking areas, staff police-verified, CCTV in common areas and never in bedrooms or toilets | [LiveLaw](https://www.livelaw.in/high-court/karnataka-high-court/karnataka-high-court-flags-massive-illegal-pg-operations-bengaluru-550527) |
| Bengaluru records | "Operators must maintain current records of occupants, including their identity proof, permanent address, emergency contacts, and check-in/check-out times." | Same |
| Pune | Police order of 3 July 2026. 113 landlords and PG operators were acted against on 8 August. Online "Tenant/Paying Guest Information Request" exists | [Punekar News](https://www.punekarnews.in/113-landlords-in-pune-face-police-action-heres-what-they-failed-to-do/) |
| Pune, one area | One police station asked for students' Aadhaar copies, institute ID and a list with names, addresses and phones | [Punekar News](https://www.punekarnews.in/pune-vishrambaug-police-seek-student-records-from-pgs-hostels-in-budhwar-peth/) |
| Delhi | A draft bill, not law: registration and licence, at most 3 months' deposit, 30 day notice, visitor register, CCTV, night guard above 15 students | [Business Today](https://www.businesstoday.in/india/story/licencing-cap-on-rent-cctv-cameras-delhi-plans-to-regulate-pgs-after-satya-niketan-building-collapse-554184-2026-09-09) |
| Tamil Nadu | Women's and children's hostels need a licence under the 2014 Act | [PRS copy of the Act](https://prsindia.org/files/bills_acts/acts_states/tamil-nadu/2014/2014TN18.pdf) (snippet only) |
| Hyderabad | Lodging trade licence and police registration | Commercial guides only, not verified |
| Food | From 1 April 2026, basic FSSAI registration covers turnover up to ₹1.5 crore | [FSSAI order](https://www.fssai.gov.in/upload/advisories/2026/03/69b4054bb6cd6Order%20dated%2013thMarch2026_Revised%20Turnover%20threshold.pdf) |

Police portals need the owner's own login, and forms differ by city. A printable packet and a register export are still the right approach. We did not get an official field list for any state.

### ID documents and privacy

- UIDAI's circular for offline verifiers says do not collect or store the Aadhaar number, and if a copy is kept the number must be "redacted/ masked and irretrievable". It also says another ID must be accepted ([UIDAI circular](https://www.uidai.gov.in/images/DosandDon_ts_for_Offline_Verification_Seeking_entities.pdf)).
- UIDAI now runs registration for offline verifiers ([UIDAI](https://uidai.gov.in/en/ovse)). A full ban on photocopies was reported as coming; we found no notification of it ([Business Today](https://www.businesstoday.in/india/story/do-you-still-need-aadhaar-for-hotel-check-ins-heres-what-is-changing-552102-2026-08-30)).
- DPDP Rules 2025: most duties apply from about May 2027. A child's data needs a parent's verifiable consent ([PIB](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)). Commentary reads a one year minimum for processing logs ([SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/), snippet only).

**What our code does today** (`src/domain/kyc.ts`, `src/server/store/residents.ts`):

- It masks the typed number to the last four digits. Good.
- It stores any uploaded image or PDF whole, encrypted with AES-256-GCM. An Aadhaar card photo therefore keeps the full number.
- It sets `retention_until` but no job ever deletes anything.
- The move-in form says "Only a masked Aadhaar number is kept; files are encrypted and deleted after you leave". Two parts of that are not true.
- The visitor notice says data is kept 90 days. Nothing deletes it.

### Deposits and electricity

- Karnataka's 2025 rent amendment, in force from January 2026, does not change deposit limits ([Khaitan & Co](https://www.khaitanco.com/sites/default/files/2026-04/17042026%20-%20ERGO%20-%20Karnataka%20Rent%20(Amendment)%20Act.pdf)). Whether a per-bed PG is a tenancy at all is unsettled.
- Charging more than the power company's rate is widely described as unlawful ([Tamil Nadu regulator release, 2010](https://kygcms.tn.gov.in/cms_migrated/document/press_release/pr040810_e_656.pdf), snippet only). We found no Delhi, Maharashtra or Karnataka order on PG sub-meters.

## The first hour

What a new owner must do:

| Step | Time (estimate) | Where owners drop out |
|---|---|---|
| Name, UPI ID, one property | 5 min | None |
| Rooms and beds for 60 beds | 20 to 40 min one by one | Our forms add one room or bed at a time |
| Residents with rent, deposit paid, joining date | 30 to 60 min by import | We have no import |
| Opening dues and deposit held | 10 min | We cannot record either |
| Rent rules: due day, late fee, notice | 5 min | One rule for the whole business |
| Meter opening readings | 10 min | We have no meters |
| Print QR sheet and put it up | 15 min | Needs a printer |
| Add warden and cook logins | 5 min | No way to add staff in the app |

Why they stop:

- Re-typing. Rivals offer Excel import ([TrackMyPG](https://trackmypg.com/), [My PG Manager](https://mypgmanager.com/pricing)).
- Mid-month start. Old dues and held deposits do not fit, so the first screen is wrong.
- Staff. The warden will not install an app or remember a password (estimate). A link that opens a today screen is enough.
- Residents. KYC loops and login codes put them off (quote 16). Never block the pay page behind KYC.

## Where we can win

1. **Proof at exit.** A dated notice with a receipt the resident keeps, a move-in checklist with photos, and a settlement statement where each deduction has a reason. No rival we read leads with this. It answers the largest complaint.
2. **A meter bill the resident can check.** Photo of the reading, rate, days, split and the arithmetic on the resident page. Splitting is common; showing the proof is not (estimate from vendor feature lists).
3. **Works without a gateway, and says so honestly.** `wa.me` reminders, the owner's own UPI ID, "I have paid" with a reference number, staff confirm. No MDR, no 2.36% gateway fee, no false "sent".

A smaller one: **your data is always yours.** Free export, read-only access after a plan ends.

## What changed since docs/04 (corrections)

| Old statement | Now |
|---|---|
| TrackMyPG ₹299 and ₹599 | Own site shows ₹699, ₹999, ₹1,499 |
| Room Rover ₹35 down to ₹26, all features | Now modular, from ₹12 a bed |
| RentOk "free essentials, custom premium" | No public price; owners report a paid subscription |
| No flat ₹159 rival listed | My PG Manager, with a free plan |
| GST entry "12AA" | Entry 12A |
| "Karnataka reported to mirror deposit caps from January 2026" | The amendment does not change deposit limits |
| "Collect masked copy only" marked (estimate) | Supported by the UIDAI circular |
| README "Excel import planned", KYC "masked" | Still no import; images are not masked |
| Food saving of about ₹10,000 a month (docs 02, 05, 06) | No independent evidence. Do not use it in sales until a pilot measures it |
| AGENTS "20 to 500 beds" | This round targets 20 to 300 |

Docs 05 prices need a fresh look. A 30 bed owner would pay ₹1,199 with us and ₹159 elsewhere.

## Sources not reachable

- barandbench.com, deccanherald.com, newslaundry.com, freepressjournal.in, siasat.com, theprint.in, capterra.in: refused our fetch. Claims from them are marked or left out.
- stayqa.com, rentok.com/pricing, sudhirrao.com: did not load.
- No CBIC primary copy of the September 2025 rate notification.
- No KERC, MERC or DERC rule on PG sub-meters.
- No official police field list for any state.
- YouTube comments and owner forums were not searched in depth. No Techjockey or SoftwareSuggest reviews with useful content for PG tools.
