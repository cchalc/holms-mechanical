---
title: "Fleet universe: prospects within reach of the shop"
summary: "53 businesses within about 25 km driving of Holm's Mechanical that run vehicles the shop can service, with area, sector, fleet-size ranges, CVSE likelihood and the sources behind each fact. Counts, method and limits, without scores."
date: 2026-12-20
tags: [fleet, prospects, fleet-universe, holms-mechanical]
draft: false
---

# Fleet universe: prospects within reach of the shop

The fleet universe is every business within about 25 km driving of the shop (7504 Vantage Place,
Tilbury) that runs vehicles Holm's can service. This run found **53 prospects** with real evidence.
Each has a business address, a distance estimate, a fleet-size range with a confidence level, the
vehicle types it runs, and a CVSE likelihood. Every fact links to a claim and a source in the
research ledger. Nothing here is scored or ranked for outreach; that is the next step.

## Counts by area

| Area | Prospects |
| :--- | ---: |
| Surrey | 25 |
| Tilbury | 13 |
| Annacis Island | 5 |
| Richmond | 4 |
| North Delta | 3 |
| East Richmond | 2 |
| Ladner | 1 |

No prospects yet in Deltaport, Boundary Bay, Tsawwassen, New Westminster or Other. See the limits
below.

## Counts by sector

| Sector | Prospects |
| :--- | ---: |
| Trucking and freight | 36 |
| Courier and delivery | 4 |
| Towing and recovery | 4 |
| Passenger transport | 2 |
| Equipment and vehicle rental | 2 |
| Plumbing, heating and service trades | 1 |
| Container drayage and trucking | 1 |
| Cold storage and warehousing | 1 |
| Moving and logistics | 1 |
| Landscaping and snow services | 1 |

Trucking carriers dominate because they are the businesses that show up in the federal carrier
census. The trades, courier and municipal-facing prospects are under-counted. See the limits below.

## CVSE likelihood

41 prospects are **high**: they run tractors, trailers or buses, which fall under CVSE inspection
cycles. 9 are **medium** (straight trucks, vans over 5,000 kg, or tow trucks whose weight is not
confirmed). 3 are **low** (courier vans with no sign of heavy units). CVSE cycles are described on
the [fleet use cases](/use-cases-fleet) page.

## The biggest fleets nearby

Ten largest by reported fleet size. All ten are federal carrier census figures (high confidence).
These are self-reported power-unit counts and may lag the carrier's current fleet.

| Business | Area | Power units | Driving estimate (km) |
| :--- | :--- | ---: | ---: |
| Transource Freightways | Annacis Island | 254 | 4.6 |
| MCL McGill Carriers | Annacis Island | 214 | 9.1 |
| Pillars-Stryder Transport | East Richmond | 177 | 3.5 |
| Ready to Haul Transportation | Surrey | 149 | 15.4 |
| Western Pacific Transport | Surrey | 148 | 15.5 |
| Acme Transport | Surrey | 124 | 12.5 |
| Transworld Xpress | Surrey | 116 | 14.6 |
| Atlantic Truck Lines | Surrey | 97 | 19.8 |
| Supersonic Transport | Surrey | 97 | 21.1 |
| HAP Trucking | Tilbury | 95 | 1.6 |

Together, the 40 carriers that the census covers report 2,540 power units.

## What each source gave

- **FMCSA Company Census (BC carriers, open data):** the best source for fleet size. It gave 40 of the
  53 prospects, all high confidence, with the unit mix (tractors, trailers, buses, straight trucks).
  It cannot name businesses that run only vans or trades fleets, and it covers only carriers with a
  USDOT number.
- **City of Surrey business licences (open ArcGIS layer):** the best source for names and
  addresses in Surrey, with point locations. It gave 9 prospects (towing, rental and courier
  businesses) with category-only fleet estimates. Its categories are broad, so most of its 27,000
  rows are not fleets.
- **Company websites and search summaries:** gave four named prospects with a stated vehicle mix
  (Culver City Transport, NuMode Delivery Solutions, Atkinson Landscaping, PJB Mechanical).
  Their counts are estimates; the page text was not verified line by line.
- **Job Bank, November 2026 (open data):** a useful area signal, not a prospect source. It showed
  119 driver, truck, mechanic and dispatch vacancies in Delta, 645 in Surrey and 49 in Richmond.
  Postings carry no employer name, so it cannot name a prospect.
- **OpenStreetMap geocoding:** placed each address on the map. Accurate to a street or building,
  about 300 m.

## Sources that did not work here

- **Richmond Business Directory:** the download is an ASP.NET form postback. It was not submitted,
  because the research rules rule out forms. A one-off download by hand would close this gap.
- **Delta Business Directory and Delta Chamber directory:** both are searchable forms. Not used.
- **Surrey hub CSV endpoint:** rejected the request. The ArcGIS Feature Service it points to worked.
- **Paid, login-gated or scraping-restricted sources:** BC Registries search, Indeed, LinkedIn and
  Yelp were excluded by their terms. Google business status was not stored.

## Method

1. Scope: the shop's location was verified by geocoding its address (49.1400, -123.0068). The
   earlier approximate location in the brief was about 2.4 km west of this.
2. Distance: straight-line distance from the shop, times 1.3 for an estimate of driving distance.
   Prospects are kept if the driving estimate is 25 km or less. Seven geocoded businesses beyond
   that line were dropped.
3. Fleet size: federal power-unit counts where they exist (high confidence). Otherwise a range
   from the business's own description (low or medium confidence). Never a single invented number.
4. CVSE likelihood: high if the business runs tractors, trailers or buses, medium if straight
   trucks or towing are reported without weights, low if only light vans are described.
5. Likely existing account: a public review screen found no named fleet customer of Holm's, so the
   flag is false for all 53. This is an absence finding, not confirmation.
6. Current provider: none recorded. No public source named a maintenance provider for any of these
   prospects.

## Limits

- **Coverage is skewed to trucking.** The census is the one source that gives fleet numbers, and it
  lists carriers, not trades or municipal contractors. Richmond's directory is blocked, and Delta's
  directory is search-only.
- **Most fleet sizes are unverified.** Only the 40 census carriers have a reported count. The other
  13 are ranges with low confidence.
- **Some addresses are street-level.** Surrey addresses on 82 Avenue and similar streets geocode to
  the street, so their distances are approximate and may be a few kilometres off.
- **Search-summary evidence.** Four web-sourced prospects rely on search summaries. Their page text
  has not been checked line by line.
- **Census figures are self-reported** and can be older than the carrier's current fleet.
- **Step timings** in the run manifest were recorded after the fact, so the order is accurate but
  the exact times are approximate.

The ledger itself is in `research/fleet-universe/`: sources, evidence, claims, prospects and the run
manifest. The next steps are scoring (#37) and the switch signals (#35).
