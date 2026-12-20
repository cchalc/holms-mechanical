---
title: "Switch signals: which nearby fleets might change provider"
summary: "What public data can and cannot say about fleets about to switch maintenance provider: the catalogue of signal types, the dated signals found by 2026-12-20, the fleets near a listed competitor, the ranked list of nearby fleets, and the limits."
date: 2026-12-20
tags: [fleet, switch-signals, prospects, holms-mechanical]
draft: false
---

# Switch signals: which nearby fleets might change provider

The question was whether public data can find companies about to change their maintenance
provider, for example when a fleet shop closes and its customers need another. Honestly, only
partly. Public sources can show dated events near a fleet: a listing for sale, a driver or manager
posting, a licence or CVSE notice. They cannot show who used a shop. The only public link from a
fleet to a provider is a mention (a review, case study, sponsorship or vehicle photo), and none was
found for any prospect in this run. So the answer is a list of nearby fleets, not of customers.

## The short answer

In 2025 and 2026, no fleet shop in Delta, Richmond or Surrey was confirmed closed, and none of the
33 competitors is confirmed to have lost its CVSE inspection status. The one competitor with a
signal is a truck and trailer repair shop in the Newton district of Surrey that is listed for sale.
A broker listing that may be the same business was first seen on 2026-07-21; the buyer and the
outcome are unknown. Around it are 20 fleets within 5 km. Those are
nearby, not customers. The ten signals that did turn up are eight job postings from five carriers hiring drivers and
a transportation manager, plus one prospect acquisition and the Newton listing. Hiring says a fleet is growing or
restaffing; it does not say it is shopping for a shop. Use the list to time calls and to find
nearby fleets, not to predict switches.

## The catalogue

Eleven signal types, each with its window as of 2026-12-20. Windows follow the owner's rules in
CONTEXT.md: 24 months for a competitor closing, being sold or losing CVSE status; 12 months for a
complaint; 6 months for hiring, a new tenant or location, or a permit. Three windows were not set
by the owner. Each is a proposal to confirm: prospect_ownership_change (a new type, 24 months),
registry_change (24 months) and in_house_mechanic_role (6 months, as for hiring).

| Type | Counts when | Window | Public source, and whether it could be detected |
| :--- | :--- | ---: | :--- |
| competitor_closed | A competitor stops trading | 24 mo | Directory diffs and closure notices. No baseline snapshots yet, so none counted this run. |
| competitor_sold_or_listed | A competitor is listed for sale or sold | 24 mo | Broker listings (DealStream was blocked; read through a search summary). Completed sales need a registry or news source. |
| competitor_ownership_change | A new owner or controlling party | 24 mo | Not detectable free: BC Registries needs a key or fees. Not counted. |
| competitor_lost_cvse | A DIF loses status for cause | 24 mo | CVSE bulletin 02-2026 (published 2026-07-07). It names no city, and none of the 33 matched by name. The DIF finder is a JavaScript app and was not read. |
| new_business_or_location | A new fleet business or site | 6 mo | Richmond licence PDF (no extractable text) and Surrey Business Licenses (title only). Not detectable in this run. |
| fleet_hiring | A prospect posts a driver, fleet or transport manager role | 6 mo | Job Bank postings, checked by name. The monthly CSV was not downloaded. |
| in_house_mechanic_role | A prospect drops a mechanic role it had posted | 6 mo | Not available: a drop needs repeat Job Bank snapshots, and one snapshot was taken. Posted roles are context only. |
| provider_complaint | A dated public complaint names a maintenance provider | 12 mo | Not detectable free and dated. Google and Yelp are barred by their terms; local news was paywalled or blocked. Undated reviews of ATI, Freeway and Walker were not counted. |
| development_or_permit | A development or permit near a prospect | 6 mo | Surrey Development Applications has no date field, so it cannot be placed in a window. Richmond and Delta council agendas were not read. |
| registry_change | A fleet competitor's registration change: operating authority suspended or revoked, amalgamation, or dissolution | 24 mo | FMCSA SAFER (free for a USDOT number). BC dissolutions and amalgamations are credential-gated and not sourced. |
| prospect_ownership_change | A prospect is bought or merged | 24 mo | Company updates and SEC filings. Added this run; the window is a proposal for the owner to confirm. |

## The signals found

Ten signals fall inside their windows as of 2026-12-20. Strength is shown as weak, moderate or
strong, the evidence grade behind each signal. It is not a prospect score; the ranked list below uses these signals.

| Date (first seen or posted) | Subject | Type | Evidence | Source |
| :--- | :--- | :--- | :--- | :--- |
| 2026-06-29 | Kapa Logistics (prospect, Delta) | fleet_hiring: long haul driver | weak | Job Bank posting, via search summary |
| 2026-07-21 | Truck and trailer repair shop, Newton, Surrey (competitor, name not published) | competitor_sold_or_listed | weak, unconfirmed | DealStream listing (blocked) and Commercial Sutton listing (read) |
| 2026-07-22 | Supreme Chain Logistics (prospect, Surrey) | fleet_hiring: transportation manager | weak | Job Bank posting, via search summary |
| 2026-08-10 | MCL McGill Carriers (prospect, Delta) | prospect_ownership_change: agreed sale to Proficient Auto Logistics | strong | Company update (read); SEC filing note (read) |
| 2026-08-17 | Supersonic Transport (prospect, Surrey) | fleet_hiring: long haul driver | weak | Job Bank employer page, via search summary |
| 2026-10-28 | Kapa Logistics (prospect, Delta) | fleet_hiring: long haul driver | weak | Job Bank posting, via search summary |
| 2026-11-13 | Lenmark Truckline (prospect, Surrey; Job Bank lists it as Lenmark Trucklines Ltd) | fleet_hiring: long haul driver | weak | Job Bank employer page, via search summary |
| 2026-11-19 | Supreme Chain Logistics (prospect, Surrey) | fleet_hiring: transportation manager | weak | Job Bank posting, via search summary |
| 2026-11-23 | HAP Trucking (prospect, Delta) | fleet_hiring: long haul driver, LMIA requested | weak | Job Bank posting, via search summary |
| 2026-12-15 | Supersonic Transport (prospect, Surrey) | fleet_hiring: long haul driver | weak | Job Bank employer page, via search summary |

Notes on the rows:

- The Newton listing is a being-sold signal, not a closure. The DealStream page blocked automated
  reads, so the July 21 date is the first date seen in a search summary. The Commercial Sutton
  listing is read and gives a business price, with the real estate offered separately. The listed
  business is not confirmed to be the same one as the DealStream listing. The competitor ledger
  carries the same caveat.
- The MCL McGill acquisition is the strongest signal here. The company's own update (2026-08-10)
  says the MCL McGill name stays in Canada and announces no location or service change. The SEC
  note says the acquisition closed on 2026-08-13. A new owner can consolidate maintenance; nothing
  public says it has.
- Three Job Bank pages fetched for leads that were not counted returned HTTP 410. The counted
  postings were not fetched; their dates come from search summaries of Job Bank, are marked as
  paraphrases in the ledger, and should be checked on Job Bank before a call.
- Where a prospect posts more than one role, each posting is its own signal. Prospects with
  signals: six.

## Fleets near the listed competitor

The Newton listing has no street address, so distances are measured from the Newton area centroid
(49.140911, -122.850655), an OpenStreetMap point for the district. Distances are straight-line and
the real distance by road will differ. These 20 prospects are within 5 km. Each link is
`nearby_fleet` with basis "proximity" and low confidence. None is stated as a customer.

| Prospect | Area | Distance from centroid (km) |
| :--- | :--- | ---: |
| Denver Transport | Surrey | 0.47 |
| SOP Logistics Ltd | Surrey | 0.47 |
| Rev Courier Services Ltd | Surrey | 0.76 |
| Western Pacific Transport | Surrey | 0.83 |
| Trans-Logic Freight Systems | Surrey | 0.86 |
| Ready to Haul Transportation | Surrey | 1.15 |
| Hustle Delivery | Surrey | 1.49 |
| Supersonic Transport | Surrey | 2.02 |
| Ancor Transport | Surrey | 2.02 |
| Supreme Chain Logistics | Surrey | 2.02 |
| Hilltop Towing Ltd | Surrey | 2.03 |
| ASAP Towing Ltd | Surrey | 2.24 |
| A Hook N Go Towing Ltd | Surrey | 2.34 |
| Harry Towing Ltd | Surrey | 2.68 |
| Lenmark Truckline | Surrey | 3.10 |
| Natt Enterprises | Surrey | 3.11 |
| Herc Rentals | Surrey | 3.32 |
| Arsh Gill Trucking | North Delta | 3.62 |
| Wagon Transport | North Delta | 4.05 |
| Atlantic Truck Lines | Surrey | 4.22 |

No probable-customer link was found. Nothing public ties any of the 53 prospects to a named
competitor (no review, case study, sponsorship or vehicle photo). Reviews of ATI, Freeway and
Walker were read; they name no prospect. If one appears, it becomes a `probable_customer` link with
its basis.

## The ranked list: which nearby fleets to call first

Each of the 53 prospects in the fleet universe is scored as of 2026-12-20. None is marked as an
existing account, so all 53 are ranked. The top 15 are below, with the parts of each score, a
reason to call now, and a draft opener. The full list, one row per prospect, is in
`research/switch-signals/ranking.json`. An opener is a draft for the owner to read and edit. None
has been sent to anyone.

### Top 15

1. **Marpole Transport** (Tilbury, 1.5 km): **58**. Fit 38, signal 0, proximity 20.
   - Why now: No dated signal in its window. Fit 38 of 40 and 1.5 km away.
   - Draft opener (not sent): "Hi Marpole Transport team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. We also have courtesy cars, subject to availability, so a driver can keep working while a unit is in. Would a short call this week suit you?"
2. **Bobell Express** (Tilbury, 1.5 km): **53**. Fit 33, signal 0, proximity 20.
   - Why now: No dated signal in its window. Fit 33 of 40 and 1.5 km away.
   - Draft opener (not sent): "Hi Bobell Express team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
3. **R S Gill Express** (Tilbury, 0.2 km): **50**. Fit 30, signal 0, proximity 20.
   - Why now: No dated signal in its window. Fit 30 of 40 and 0.2 km away.
   - Draft opener (not sent): "Hi R S Gill Express team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
4. **Kapa Logistics** (Tilbury, 1.6 km): **50**. Fit 29, signal 1, proximity 20.
   - Why now: Posted a fleet role on 2026-10-28, 53 days before the reference date. Hiring shows growth or restaffing, not a decision to change shop.
   - Draft opener (not sent): "Hi Kapa Logistics team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
5. **Thunder Bal Distributors** (Tilbury, 1.6 km): **49**. Fit 29, signal 0, proximity 20.
   - Why now: No dated signal in its window. Fit 29 of 40 and 1.6 km away.
   - Draft opener (not sent): "Hi Thunder Bal Distributors team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
6. **Blue Land Transportation** (Tilbury, 2.5 km): **48**. Fit 33, signal 0, proximity 15.
   - Why now: No dated signal in its window. Fit 33 of 40 and 2.5 km away.
   - Draft opener (not sent): "Hi Blue Land Transportation team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
7. **Blue Trans Logistics** (Tilbury, 2.5 km): **48**. Fit 33, signal 0, proximity 15.
   - Why now: No dated signal in its window. Fit 33 of 40 and 2.5 km away.
   - Draft opener (not sent): "Hi Blue Trans Logistics team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
8. **Stryder Motorfreight Canada** (East Richmond, 3.5 km): **48**. Fit 33, signal 0, proximity 15.
   - Why now: No dated signal in its window. Fit 33 of 40 and 3.5 km away.
   - Draft opener (not sent): "Hi Stryder Motorfreight Canada team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
9. **Bronco Transportation Systems** (Tilbury, 3.9 km): **48**. Fit 33, signal 0, proximity 15.
   - Why now: No dated signal in its window. Fit 33 of 40 and 3.9 km away.
   - Draft opener (not sent): "Hi Bronco Transportation Systems team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
10. **Pacific Blue Cold Storage** (Tilbury, 3.9 km): **48**. Fit 33, signal 0, proximity 15.
   - Why now: No dated signal in its window. Fit 33 of 40 and 3.9 km away.
   - Draft opener (not sent): "Hi Pacific Blue Cold Storage team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
11. **Gulzar Transport** (Tilbury, 3.1 km): **46**. Fit 31, signal 0, proximity 15.
   - Why now: No dated signal in its window. Fit 31 of 40 and 3.1 km away.
   - Draft opener (not sent): "Hi Gulzar Transport team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. We also have courtesy cars, subject to availability, so a driver can keep working while a unit is in. Would a short call this week suit you?"
12. **Triple S Logistics** (Tilbury, 3.1 km): **45**. Fit 30, signal 0, proximity 15.
   - Why now: No dated signal in its window. Fit 30 of 40 and 3.1 km away.
   - Draft opener (not sent): "Hi Triple S Logistics team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
13. **Sistema Transport** (Ladner, 4.5 km): **45**. Fit 30, signal 0, proximity 15.
   - Why now: No dated signal in its window. Fit 30 of 40 and 4.5 km away.
   - Draft opener (not sent): "Hi Sistema Transport team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"
14. **Trans Can Movers** (Annacis Island, 7.3 km): **45**. Fit 35, signal 0, proximity 10.
   - Why now: No dated signal in its window. Fit 35 of 40 and 7.3 km away.
   - Draft opener (not sent): "Hi Trans Can Movers team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. We also have courtesy cars, subject to availability, so a driver can keep working while a unit is in. Would a short call this week suit you?"
15. **Wagon Transport** (North Delta, 9.5 km): **45**. Fit 33, signal 2, proximity 10.
   - Why now: No dated signal in its window. Fit 33 of 40 and 9.5 km away. It is also near a competitor that may be listed for sale (the listing is unconfirmed; proximity only).
   - Draft opener (not sent): "Hi Wagon Transport team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. We do CVSE inspections for trailers and trucks, and we can put your renewal dates on one calendar so the units come in together. Would a short call this week suit you?"

### How the score works

Each prospect scores up to 100 in three parts. The parts add up to the total.

- **Fit, up to 40.** Fleet size, up to 15: the midpoint of the estimated size. Five to 29 units
  score best. Very large fleets, which often run their own shops, score less. What the fleet runs,
  up to 15: vans 15, medium and straight trucks 13, trailers 12, tow and rental units 8, tractors 4,
  buses 3. A fleet with several types gets the average of them. CVSE inspection likelihood, up to
  10: high 10, medium 5, low 0.
- **Signal, up to 40.** Each dated signal inside its window counts for its catalogue base strength,
  times the strength of its evidence, times how recent it is. Recency falls in a straight line from
  1 on the event date to 0 at the end of the window. Signals add together, but never past 40. A
  prospect near a competitor that may be listed for sale gets 2 points, for distance alone. The listing is unconfirmed.
- **Proximity, up to 20.** 20 points within 2 km, falling to 3 within 25 km, and none beyond that.

A catalogue type marked as not available counts nothing. A tie goes to the nearer prospect. Every
weight is in one module, `src/domain/ProspectScore.ts`, and the reasons are in
`docs/adr/0002-prospect-score.md`.

### Limits

- **Hiring shows growth, not a decision to shop around.** A posted driver or fleet manager role
  means a fleet is growing or restaffing. It is a reason to call. It is not evidence of a switch.
- **The signal part is small today.** 23 of the 53 prospects score at least 1 signal point. The
  highest is 8, for the MCL McGill ownership change. The order is mostly set by fit and distance.
- **The Newton listing adds 2 points to 20 nearby fleets.** The listing is not confirmed to be the
  same business as the DealStream listing, and its buyer is unknown. Nearby fleets are not customers.
- **Tractor-heavy fleets rank lower, and the weighting is the owner's call.** 36 of the 53
  prospects run tractors, and 30 run tractors and trailers only. Their vehicle points average 8 of
  15, where a van or truck fleet gets 13 to 15. At the same size and CVSE likelihood, a tractor fleet
  ranks lower. Even so, 13 of the top 15 include tractors, because distance and CVSE carry most of
  the score. Whether to weight tractors more heavily, or to count only trailers, vans and trucks, is
  an owner decision (ADR 0002, options 1 to 3).
- **Openers are drafts.** One is written for every prospect so the data is complete, but only the
  top 15 are shown here. None has been sent.
- **One proposed window moves a score today.** The 24-month window for a prospect's ownership change
  is a proposal for the owner to confirm. It scores the MCL McGill change.
- **Sizes are estimates.** A low-confidence size earns at most 8 fleet-size points.

## What was checked and not counted

- **Prospect checks.** All 53 prospects in the fleet universe were checked for public news,
  expansion, acquisition and complaints: 52 by a search of their own name, and Stryder Motorfreight
  from the Pillars-Stryder search results (a derivation, step 030). Five carriers got a second,
  Job Bank-restricted hiring search.
  Every check is a step in the run manifest, with its outcome.
- **Competitor sweep.** Five general searches looked for closures, sales and CVSE losses across the
  33 shops. The CVSE bulletin was then read in full and its 16 entries compared by name with the
  33. None matched. The bulletin gives no city, so a local match cannot be ruled out, only a name
  match.
- **Mechanic postings (context only).** Acme Transport's truck and trailer mechanic postings,
  dated 2026-08-01 and 2026-09-24, suggest restaffing or building an in-house shop, which points
  away from an outside provider. They are not counted.
- **Expired or out-of-window items.** An Acme mechanic posting dated 2026-05-15 is outside the
  six-month window. Earlier 2026 items are also outside it: LMIA approvals for Wagon Transport in
  Q1 2026, and a driver posting for Ancor Transport reported in March 2026.
- **Not a catalogue type.** Two 2025 items about prospects concern pay or a regulator, not a
  maintenance provider. Neither fits a catalogue type, so neither is counted.
- **Not counted for lack of a dated, free source.** An Atlantic Truck Lines posting dated 2026-10-27
  came from a job aggregator, not Job Bank, so it is not counted. A Nijjar Trucking posting from
  "August 2026" and an Acme assistant transportation manager posting from "November 2026" have
  month-only dates, so they are not placed. Blue Land and Trican postings have no dates.
- **Registry.** FMCSA's snapshot for Transworld Xpress, with data as of 2026-12-18, shows its
  authority active. No registry change is counted.

## Leads for a future universe refresh

These came up during the search but are not added to the fleet universe or the competitor list, as
the universe belongs to its own topic:

- **Coast Truck and Trailer Repair, 82 Avenue, Surrey.** A search summary reports it sold to
  another company in Q4 2025. Not in the 33; not verified.
- **Delta Truck Repair, 7195 Progress Way, Delta.** A YellowPages entry marks it permanently closed,
  but its own site still advertises service at that address, and the address matches a listed
  competitor (Delta Truck and Trailer). No date, so not a signal. This conflict is worth a phone
  call before any visit.
- **Rapid Truck and Trailer Repairs.** Named in CVSE bulletin 02-2026, suspended pending
  investigation on 2025-07-18 and still listed as active. The bulletin gives no city.
- **Other Surrey truck and trailer shops** seen in licence and directory results: Jushan Truck and
  Trailer (Suncrest Drive), Saggu Truck and Trailer (incorporated 2024), and Countryside Truck and
  Trailer Repair.
- **A second DealStream listing** for a heavy duty truck and trailer repair facility, location not
  confirmed.

## Method, windows and limits

**Method.** Public web only: search, page fetches, and Crane where a page needed rendering. No
logins, forms or contact with any business. Every check is a step in `research/switch-signals/run_manifest.json`,
with its source and outcome. Timings are recorded as they were taken: per-batch timings are
bracketed by the timestamps taken before and after each batch and are marked as reconstructed.
Totals: 83 steps: 65 searches, 9 fetches or parses that succeeded, 7 that failed, and two derivations.
Signals and links are in `research/switch-signals/`, and every claim cites a source in that
ledger. The ledger is self-contained; it copies the Newton listing from the fleet competitor ledger.

**Windows.** Counted only when the event date falls inside the type's window on 2026-12-20. Events
outside the window are left out of the signal file and noted above.

**Limits.**

- Job Bank monthly CSV was not downloaded. Hiring was checked by name, so a posting from a
  prospect that did not surface in search will be missing.
- The three Job Bank pages fetched directly were for uncounted leads and returned HTTP 410. The
  counted postings were not fetched; their dates come from search summaries and are marked as
  paraphrase in the ledger.
- The Richmond 2026 licence PDF and the CVSE DIF finder could not be read. Surrey's licence dataset
  rendered its title only, so the new-tenant check was not completed.
- The Surrey development layer has no date field, so development and permit signals were not placed.
- Review aggregators give dates that do not match the reviews they show, so no review is counted.
- Business names only. No individual is named, and no contact detail is recorded.
- Two sources were read through search summaries (the DealStream listing and some carrier records).
  They are marked as such.
- Three proposals await the owner: the eleventh type, prospect ownership change (24 months), the
  24-month window for registry changes, and the 6-month window for in-house mechanic roles. Each
  should be confirmed before the ranking relies on it. Only the first one moves a score today, since
  no registry or in-house role change is counted.
