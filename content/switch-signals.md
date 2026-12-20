---
title: "Switch signals: which nearby fleets might change provider"
summary: "What public data can and cannot say about fleets about to switch maintenance provider: the catalogue of signal types, the dated signals found by 2026-12-20, the fleets near a listed competitor, and the limits."
date: 2026-12-20
tags: [fleet, switch-signals, prospects, holms-mechanical]
draft: false
---

# Switch signals: which nearby fleets might change provider

The question was whether public data can find companies about to change their maintenance
provider, for example when a fleet shop closes and its customers need another. Honestly, only
partly. Public sources can show dated events near a fleet: a listing for sale, a driver or mechanic
posting, a licence or CVSE notice. They cannot show who used a shop. The only public link from a
fleet to a provider is a mention (a review, case study, sponsorship or vehicle photo), and none was
found for any prospect in this run. So the answer is a list of nearby fleets, not of customers.

## The short answer

In 2025 and 2026, no fleet shop in Delta, Richmond or Surrey was confirmed closed, and none of the
33 competitors is confirmed to have lost its CVSE inspection status. The one competitor with a
signal is a truck and trailer repair shop in the Newton district of Surrey that is listed for sale.
A broker listing that may be the same business was first seen on 2026-07-21; the buyer and the
outcome are unknown. Around it are 20 fleets within 5 km. Those are
nearby, not customers. The signals that did turn up are mostly job postings from carriers that are
hiring drivers and mechanics, plus one prospect acquisition. Hiring says a fleet is growing or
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
| in_house_mechanic_role | A prospect posts (or drops) a mechanic role | 6 mo | Job Bank postings. Drops need repeat snapshots, so none counted. |
| provider_complaint | A dated public complaint names a maintenance provider | 12 mo | Not detectable free and dated. Google and Yelp are barred by their terms; local news was paywalled or blocked. Undated reviews of ATI, Freeway and Walker were not counted. |
| development_or_permit | A development or permit near a prospect | 6 mo | Surrey Development Applications has no date field, so it cannot be placed in a window. Richmond and Delta council agendas were not read. |
| registry_change | A fleet competitor's registration change: operating authority suspended or revoked, amalgamation, or dissolution | 24 mo | FMCSA SAFER (free for a USDOT number). BC dissolutions and amalgamations are credential-gated and not sourced. |
| prospect_ownership_change | A prospect is bought or merged | 24 mo | Company updates and SEC filings. Added this run; the window is a proposal for the owner to confirm. |

## The signals found

Twelve signals fall inside their windows as of 2026-12-20. Strength is shown as weak, moderate or
strong, the evidence grade behind each signal. It is not a prospect score; that is ticket #37.

| Date (first seen or posted) | Subject | Type | Evidence | Source |
| :--- | :--- | :--- | :--- | :--- |
| 2026-06-29 | Kapa Logistics (prospect, Delta) | fleet_hiring: long haul driver | weak | Job Bank posting, via search summary |
| 2026-07-21 | Truck and trailer repair shop, Newton, Surrey (competitor, name not published) | competitor_sold_or_listed | weak, unconfirmed | DealStream listing (blocked) and Commercial Sutton listing (read) |
| 2026-07-22 | Supreme Chain Logistics (prospect, Surrey) | fleet_hiring: transportation manager | weak | Job Bank posting, via search summary |
| 2026-08-01 | Acme Transport (prospect, Surrey) | in_house_mechanic_role: truck and trailer mechanic | weak | Job Bank employer page, via search summary |
| 2026-08-10 | MCL McGill Carriers (prospect, Delta) | prospect_ownership_change: agreed sale to Proficient Auto Logistics | strong | Company update (read); SEC filing note (read) |
| 2026-08-17 | Supersonic Transport (prospect, Surrey) | fleet_hiring: long haul driver | weak | Job Bank employer page, via search summary |
| 2026-09-24 | Acme Transport (prospect, Surrey) | in_house_mechanic_role: truck and trailer mechanic | weak | Job Bank employer page, via search summary |
| 2026-10-28 | Kapa Logistics (prospect, Delta) | fleet_hiring: long haul driver | weak | Job Bank posting, via search summary |
| 2026-11-13 | Lenmark Trucklines (prospect, Surrey) | fleet_hiring: long haul driver | weak | Job Bank employer page, via search summary |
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
  signals: seven.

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
- **Expired or out-of-window items.** An Acme mechanic posting dated 2026-05-15 is outside the
  six-month window. Earlier 2026 items are also outside it: LMIA approvals for Wagon Transport in
  Q1 2026, and a driver posting for Ancor Transport reported in March 2026.
- **Not a catalogue type.** Two 2025 items about prospects concern pay or a regulator, not a
  maintenance provider, and fall outside every window. Neither is counted.
- **Not counted for lack of a dated, free source.** An Atlantic Truck Lines posting dated 2026-10-27
  came from a job aggregator, not Job Bank, so it is not counted. A Nijjar Trucking posting from
  "August 2026" and an Acme assistant transportation manager posting from "November 2026" have
  month-only dates, so they are not placed. Blue Land and Trican postings have no dates.
- **Registry.** Transworld Xpress appears in two aggregators as suspended (2026-07-10) or revoked
  (2026-12-12). FMCSA's own snapshot, with data as of 2026-12-18, shows its authority active. No
  registry change is counted.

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
  should be confirmed before the ranking in ticket #37 uses it.
