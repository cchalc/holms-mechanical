---
title: "Customer journeys: how typical services flow end to end"
summary: "The generic repair-shop journey, then seven service flows (tire changeover, check-engine diagnosis, brakes, maintenance, out-of-province inspection, CVSE inspection, fleet account), each with Holm's today, pain points and automation and marketing hooks."
date: 2026-12-19
tags: [customer-journey, service-blueprint, automation, operations, holms-mechanical]
draft: false
---

# Customer journeys: how typical services flow end to end

This page turns the [industry research](industry-operations), the
[voice of the customer](user-research-synthesis) and the [baseline](holms-baseline) into
**service blueprints**. Each blueprint shows what the customer does, what the shop does in front
of and behind the counter, and the systems involved. It starts with the generic journey every
visit shares, then covers seven typical services. For each step it marks where Holm's is today,
where the friction is, and which **[BPA]** (business-process automation) or **[MKT]**
(marketing) change would help.

Diagrams use Mermaid so the visualization app can render them. The "Holm's today" notes come from
the public website and reviews only. The shop's internal process was not observed, so treat them
as hypotheses to check with the team.

## 1. The generic journey

Every service visit passes through the same 14 steps. They are grouped into five phases.

```mermaid
flowchart LR
  subgraph Before["Before the visit"]
    A[1 Trigger] --> B[2 Search] --> C[3 Evaluate] --> D[4 Book]
  end
  subgraph Arrive["Arrival"]
    D --> E[5 Get there / mobility] --> F[6 Check-in & write-up]
  end
  subgraph Decide["Diagnosis & decision"]
    F --> G[7 Inspect - DVI] --> H[8 Estimate & prioritize] --> I[9 Approve]
  end
  subgraph Work["Work"]
    I --> J[10 Parts & repair] --> K[11 QC & road test]
  end
  subgraph After["After the visit"]
    K --> L[12 Ready, invoice & pay] --> M[13 Pickup / return] --> N[14 Follow-up, review, reminders]
    N -.next service.-> A
  end
```

| # | Step | What the customer wants | Holm's today | Main friction | Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Trigger** | Know when something needs doing | A warning light, a noise, a season, a legal deadline, or a reminder. No reminder program is visible on the site | Customers forget, and deferred items are lost | **[BPA]** reminders driven by time, mileage, season and deferred work |
| 2 | **Search** | Find a trustworthy shop nearby | Strong local SEO. 210 near-duplicate city pages carry risk | Holm's barely appears on Reddit or Nextdoor | **[MKT]** consistent listings, real local hubs, a referral ask |
| 3 | **Evaluate** | "Will they be honest? Can I get there?" | 4.7★ from 113 reviews, loaners, valet. No prices and no DVI proof on the site | Fear of upselling, and no price anchors | **[MKT]** sample DVI report, three price anchors, credentials |
| 4 | **Book** | A confirmed time, quickly | Request form plus phone. No date or time field, so every request needs a callback | Leads go cold before the callback. Peak-season waits | **[BPA]** real-time slot booking for standard jobs, with the form kept for diagnostics |
| 5 | **Mobility** | Don't lose my day | 15+ loaners, free valet within 30 km (72-hour minimum) | Loaner availability isn't visible when booking | **[BPA]** reserve a loaner or valet slot inside the booking flow |
| 6 | **Check-in** | Fast hand-off, concern understood | Opens 7:00 on weekdays. Key-drop not mentioned | Write-up time, and a vague concern | **[BPA]** pre-visit concern questionnaire, plus after-hours key-drop with digital check-in |
| 7 | **Inspect** | See what they see | Photo and video DVI by email (from reviews) | Quality varies between technicians | **[BPA]** a DVI template with required photos per job type |
| 8 | **Estimate** | Price, and what's urgent vs can wait | The site promises prioritization | Phone calls to explain | **[BPA]** an estimate sorted urgent / soon / later inside the DVI link |
| 9 | **Approve** | Approve from my phone | Not described | The bay sits idle until the customer calls back | **[BPA]** one-tap approval per line, and deferred lines saved automatically |
| 10 | **Parts & repair** | Done when promised | NAPA/UAP parts | Parts waits | **[BPA]** order parts on approval, and send an automatic ETA text if parts slip |
| 11 | **QC** | Fixed right the first time | Not described | Comebacks | **[BPA]** QC checklist and road-test sign-off on the RO |
| 12 | **Ready & pay** | Know it's ready, pay without waiting | Not described | Calls asking "is it ready?" | **[BPA]** "ready" text with invoice and text-to-pay |
| 13 | **Pickup / return** | Quick, or delivered back | Valet return available | After-hours pickup | **[BPA]** after-hours key pickup, and a valet return slot |
| 14 | **Follow-up** | Feel looked after, remember the next visit | The owner replies to Google reviews | No systematic review ask or reminders | **[BPA]** review request 24 hours after pickup, thank-you, deferred-work reminders. **[MKT]** referral card |

## 2. Seasonal tire changeover (with storage)

**Why it matters.** It is the highest-volume job, comes twice a year, and BC law sets the date:
winter tires or chains on designated highways from October 1 to April 30. 65% of BC drivers run
winter tires (see the [industry report](industry-operations)). Holm's stores tires free for
customers who spend at least $500 a year.

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer
  participant S as Booking system
  participant A as Service advisor
  participant T as Technician
  Note over S: Early Sept / early Mar: storage list drives invitations
  S->>C: "Your winter set is ready - pick a changeover slot" (SMS/email)
  C->>S: Picks slot + loaner/valet/key-drop
  S->>A: Day sheet with storage location & tire set ID
  C->>A: Drops off (or valet pickup)
  A->>T: RO: swap + tread/age check + TPMS
  T->>S: DVI: tread depth photos, sidewall, TPMS status
  S->>C: Report: "Fronts at 4 mm - replace before next winter (later)"
  C->>S: Approves swap (+ optional balance/alignment)
  T->>T: Swap, torque, balance; off-season set bagged & tagged
  S->>C: Ready + invoice + text-to-pay; next swap date set
  S->>C: (24 h) review ask; (5 months) next-season invitation
```

| Step | Pain point today | Hook |
| :--- | :--- | :--- |
| Trigger | Customers wait for the first cold snap, then everyone calls at once | **[BPA]** Invite storage customers to pre-book in early September and early March, then open the leftover slots to the public. **[MKT]** "BC winter tire rules: when to switch" post and social reminder in September |
| Book | The request form needs a callback during the rush | **[BPA]** Self-serve slots of fixed length, with a capacity cap per hour |
| Inspect | Tread findings get lost | **[BPA]** Record tread depth on each tire set, and forecast replacements for next season |
| Upsell (honest) | Replacement sold in a panic on the day | **[MKT]** "Plan your next tires" note sent months ahead, with rebate timing |
| Storage | The $500/year rule isn't visible at booking | **[BPA]** Show storage eligibility in the booking flow. Offer paid storage to everyone else |
| Non-swappers | 35% of BC drivers don't run winter tires | **[MKT]** All-weather tire conversion campaign for the coast |

**KPIs:** share of storage customers pre-booked by October 1 and April 1, changeovers per bay-hour,
tire replacement quotes accepted within 60 days.

## 3. Check-engine light diagnosis

**Why it matters.** It is the classic "I don't know what's wrong" visit. Trust and communication
decide the outcome, and the diagnostic fee is a common source of friction.

```mermaid
flowchart TD
  A[Light comes on] --> B{Flashing or<br/>drives badly?}
  B -- yes --> C[Call / tow: same-day triage]
  B -- no --> D[Search 'check engine light Delta']
  D --> E[Book diagnostic slot<br/>+ loaner/valet]
  C --> F[Check-in: symptoms questionnaire]
  E --> F
  F --> G[Scan + pinpoint tests<br/>diagnostic time authorized up front]
  G --> H[DVI: codes explained in plain language,<br/>photos/video of the fault]
  H --> I[Estimate: urgent / soon / later]
  I --> J{Approve?}
  J -- yes --> K[Repair → QC → clear codes → road test]
  J -- partial --> L[Deferred items saved + reminder]
  J -- no --> M[Pay diagnostic fee only]
  K --> N[Ready text + pay] --> O[Follow-up: 'Light still off?' at 7 days]
```

| Step | Pain point | Hook |
| :--- | :--- | :--- |
| Evaluate | "How much will diagnosis cost?" | **[MKT]** Publish the diagnostic fee and what it includes, and whether it is credited if the repair is approved |
| Check-in | The concern is vague ("it feels weird") | **[BPA]** Pre-visit symptom form: when, how often, which lights, a photo of the dash |
| Diagnose | Open-ended time used up without the customer agreeing | **[BPA]** Authorize the first diagnostic block at booking, with an automatic text before extending it |
| Explain | Codes mean nothing to customers | **[BPA]** Plain-language explanations of codes in the DVI. **[MKT]** "What your check-engine light means" post (there is one already, worth keeping) |
| After | Unsure the fix worked | **[BPA]** 7-day check-in text. Track comebacks |

## 4. Brake job (symptom-led)

**Why it matters.** It is high-frequency, safety-critical, and the clearest test of honesty:
pads vs rotors vs calipers, "needed now" vs "soon".

1. **Trigger.** Squeal, grinding or a pulsing pedal, or a "pads at 3 mm" note from the last visit.
2. **Book.** A brake inspection slot, possibly combined with the changeover.
3. **Inspect.** DVI with measurements (pad mm, rotor thickness against spec), photos of each
   wheel, and a brake-fluid test.
4. **Estimate.** Sorted by urgency: "front pads 2 mm: urgent. Rear pads 5 mm: next visit."
   The customer approves the front only.
5. **Repair, QC, road test, pay.**
6. **Follow-up.** The rear-pad reminder is scheduled automatically for about six months, or at
   the next changeover.

**Friction and hooks.** Customers fear the rotor upsell, so **[BPA]** include the measured value
against spec in the DVI. **[MKT]** Show a sample "measured, not guessed" brake report. The
deferred item turns into a planned visit instead of a lost one. The 36-month/60,000 km warranty
(once its terms are consistent across the site) is a closing point.

## 5. Scheduled maintenance and the NAPA 10/400 warranty

**Why it matters.** It is the retention engine. The NAPA AUTOPRO 10-year/400,000 km engine and
driveline warranty applies only if the vehicle is enrolled under 60,000 km and within 48 months
of manufacture, and then maintained "regularly and continuously" at a NAPA AUTOPRO shop.

```mermaid
flowchart LR
  A[New-ish vehicle<br/>< 48 mo, < 60,000 km] --> B[First service at Holm's]
  B --> C[Enroll in 10/400 + set schedule]
  C --> D[Reminder 2 weeks before due<br/>time OR km]
  D --> E[Self-book slot]
  E --> F[Service + DVI + warranty log]
  F --> D
  F --> G[Deferred items → planned visits]
  C -.missed interval.-> H[Warning: coverage at risk]
```

| Step | Pain point | Hook |
| :--- | :--- | :--- |
| Awareness | Customers don't know the 10/400 warranty exists | **[MKT]** "Protect your warranty" page and booking-flow banner for eligible vehicles |
| Enrolment | Eligibility rules are complex | **[BPA]** Check eligibility automatically from VIN, year and km at check-in |
| Continuity | A missed service can void coverage | **[BPA]** Reminders by time and mileage, with an escalation before a lapse |
| Proof | Warranty claims need a service history | **[BPA]** Keep the full service log and share it with the customer |

**KPIs:** vehicles enrolled, on-time service rate, retention at 24 months.

## 6. Out-of-province inspection (newcomer)

**Why it matters.** A legal trigger brings in customers with no shop loyalty. Vehicles from
outside BC must pass an inspection at a Designated Inspection Facility before ICBC registration.
There are exemptions, for example new vehicles and some vehicles from the western provinces.

1. **Trigger.** The customer moves to BC or buys out of province, and the ICBC agent says an
   inspection is needed.
2. **Search.** "Out of province inspection Delta / Surrey / Richmond". Forum advice is to ask
   about the fee, get the failures in writing, and get a second opinion on big repair bills.
3. **Evaluate.** Inspection price, turnaround, and whether the shop is a DIF.
4. **Book.** An inspection slot, often time-pressured.
5. **Inspect.** A full checklist of pass/fail items, documented with photos.
6. **Result.** A pass goes straight to the ICBC paperwork. A fail produces a prioritized list of
   items needed to pass, with prices.
7. **Repair (optional).** The customer may take the failures elsewhere. Clear documentation
   builds trust either way.
8. **Re-inspect, then follow-up.** A welcome-to-BC package: winter tire rules, storage offer,
   first-service reminder.

**Hooks.** **[MKT]** A "Moving to BC? Your vehicle checklist" post with a step-by-step guide and
a published inspection fee. **[BPA]** Fail items go straight into an estimate with "required to
pass" separated from "recommended". **[MKT]** The welcome package turns a one-off inspection into
a regular customer.

## 7. CVSE commercial vehicle inspection (recurring)

**Why it matters.** Commercial vehicles in BC's Commercial Vehicle Inspection Program are
inspected every 6 or 12 months, depending on type and weight, by CVSE-authorized inspectors at
Designated Inspection Facilities. Truck-trailer combinations mix annual and semi-annual cycles.

```mermaid
sequenceDiagram
  autonumber
  participant F as Fleet manager
  participant S as Shop system
  participant A as Fleet advisor
  participant T as Authorized inspector
  S->>S: Each unit has decal expiry + interval (6/12 mo)
  S->>F: 30 days before expiry: "3 units due in March - slots held"
  F->>S: Confirms slots (or auto-confirm under contract)
  A->>T: Units checked in (valet/yard pickup)
  T->>S: CVIP checklist + photos; defects flagged
  S->>F: Defects with price, pre-approved under $X auto-proceed
  T->>T: Repairs, re-inspection, decal
  S->>F: Monthly consolidated invoice + CSV/fleet-system export
```

| Step | Pain point | Hook |
| :--- | :--- | :--- |
| Tracking | Fleets track decal expiry in spreadsheets, and units lapse | **[BPA]** The shop holds the inspection calendar per unit and books ahead of expiry |
| Approval | Every defect needs a phone call | **[BPA]** Contracted pre-approval limits, with automatic notice above the limit |
| Downtime | Units off the road during inspection | **[BPA]** Book in quiet hours, with yard pickup by valet |
| Admin | Separate invoices per unit | **[BPA]** Monthly consolidated invoice and an export in the fleet's own format |
| Acquisition | Fleets don't know a shop nearby does CVSE | **[MKT]** Tilbury and Annacis outreach: "We'll run your CVIP calendar" |

## 8. Fleet account (onboarding and steady state)

1. **Acquisition.** Outreach to Tilbury businesses, a referral from an existing fleet customer,
   or a search for "fleet maintenance Delta".
2. **Discovery call.** Number of units, vehicle types (vans, pickups, trailers), current pain
   (downtime, billing chaos), approval rules, and the billing contact.
3. **Proposal.** A preventative-maintenance schedule per unit type, the inspection calendar,
   labour-rate terms, pre-approval limit, invoicing cycle and a named fleet manager. Holm's
   already promises "one dedicated Fleet Manager".
4. **Onboarding.** Load every unit (VIN, plate, km, inspection expiry), set reminders, and agree
   how to communicate (email, SMS or a portal).
5. **Steady state.** Scheduled PM and inspections, ad-hoc repairs under pre-approval, a monthly
   invoice and a quarterly fleet health report (units due, deferred work, spend by unit).
6. **Expansion.** Add the owner's and employees' personal vehicles with a perk such as priority
   loaners, which fits Holm's courtesy-car strength.

**KPIs:** fleet units under contract, units overdue (target zero), fleet revenue share by month
(it should smooth the tire-season peaks), and days of downtime per unit.

## 9. Where automation pays first

The [industry report](industry-operations) identifies technician hours as the binding constraint.
The best automations are the ones that **recover bay time or prevent lost demand**:

| Rank | Automation | Recovers | Journeys it changes | Effort |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Digital approval inside the DVI link (per line, urgent / soon / later) | Idle bay time while waiting for callbacks | All | Low if the current DVI tool supports it |
| 2 | Storage-driven changeover pre-booking | Peak-season chaos and lost tire customers | §2 | Medium |
| 3 | Real-time slot booking for standard jobs, with loaner and valet choice | Leads lost to callback delay | §2, §4, §5, §6 | Medium |
| 4 | Review ask and deferred-work reminders after the visit | Future demand and reputation | All | Low |
| 5 | Per-unit inspection calendar and consolidated invoicing for fleets | Lapsed units, admin time, B2B growth | §7, §8 | Medium |
| 6 | Pre-visit symptom form, plus key-drop with digital check-in | Write-up time, early-morning queue | §3, §4 | Low |
| 7 | 10/400 eligibility check and continuity reminders | Retention, warranty lapses | §5 | Low |

## 10. Data model for the visualization app

These journeys share a small set of entities. They are listed here so the Effect app (and the
future analytics repo) can model the flows directly.

| Entity | Key fields | Used in |
| :--- | :--- | :--- |
| `Customer` | type (retail / fleet), contact preference, referral source | All |
| `Vehicle` | VIN, year/make/model, km, powertrain (ICE / hybrid / EV), 10/400 enrolment | All |
| `Appointment` | slot, job type, mobility (wait / loaner / valet / key-drop), channel (form / phone / slot) | Book, Mobility |
| `RepairOrder` | status (one per journey step), timestamps per step, advisor, technician | Check-in → Pay |
| `Inspection` | template, findings with photos and video, measurements | Inspect |
| `EstimateLine` | priority (urgent / soon / later), price, decision (approved / deferred / declined) | Estimate, Approve |
| `TireSet` | season, size, tread mm per position, storage location, next swap | §2 |
| `InspectionCycle` | unit, program (CVIP / out-of-province), interval, expiry | §6, §7 |
| `FleetAccount` | units, pre-approval limit, invoicing cycle, fleet manager | §8 |
| `Review` / `Reminder` | trigger, sent, responded | Follow-up |

The timestamps on each `RepairOrder` step are the raw material for the KPIs in the industry
report: time from inspection to approval, bay idle time, and peak utilization.

## Sources

Built from this project's research pages ([industry report](industry-operations),
[competitive landscape](competitive-landscape), [voice of the customer](user-research-synthesis),
[baseline](holms-baseline)), which carry the underlying citations. These include BC government
winter-tire rules, CVSE inspection and CVIP pages, ICBC import requirements, the NAPA AUTOPRO
10/400 terms on holmsmechanical.ca, and shop-software workflow documentation. Accessed 2026-12-19.
