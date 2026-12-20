---
title: "Automation roadmap: what to build first"
summary: "Holm's Mechanical's services broken into automation use cases, ranked the way an owner would rank them: money back per dollar spent, and whether the data to do it exists today."
date: 2026-12-19
tags: automation, roadmap, fleet, databricks, prioritisation
draft: false
---

# Automation roadmap: what to build first

Holm's Mechanical runs 14 bays, 10 hoists and about eight technicians under a NAPA AUTOPRO banner
in Delta, BC. The services span retail repair, tires and seasonal storage, fleet management, CVSE
and out-of-province inspections, two warranties, a courtesy-car fleet and roadside assistance.
This page ranks what technology could do for that business. Three companion pages hold the detail:

- [Fleet use cases](/use-cases-fleet)
- [Document use cases: invoices, contracts, warranties](/use-cases-documents)
- [Shop operations use cases](/use-cases-shop-ops)

They share one [data model](/data-model), and the ranking depends on a short list of
[questions for the owner](/questions-for-the-owner).

## How the ranking works

Each use case is scored on two things:

1. **Value to the owner.** Does it recover money, win repeat work, or save the service desk time?
2. **Feasibility with the data that exists.** Can it run on what the shop already records, or does
   it need new data capture, new hardware or a vendor contract first?

High value with low feasibility goes on the "later" list. It is not dropped. Low value is dropped,
however feasible it is.

## The finding that gates everything

Online booking runs on **TireConnect**, a tire-shop scheduling widget embedded on the homepage and
the booking page. It offers appointment webhooks but no documented bulk export. The system that
holds repair orders, invoices, odometer readings and declined work (the shop management system, or
DMS) is not visible from the website. **Every use case below reads repair-order data, so the first
job is to find out which DMS the shop uses and how to get a scheduled export out of it.**

## Tier 0: the prerequisite

| # | Use case | Why it comes first |
|---|---|---|
| 0 | **Shop-data foundation.** Identify the DMS, schedule an export of repair orders, invoices and customers into one data model, and capture odometer on every repair order (plus GVW and body type for fleet units) | Nothing else works without it. Capturing odometer is a free process change, and it unlocks three use cases |

## Tier 1: do first

High value, small or medium effort, data that very likely exists.

| # | Use case | The owner's problem | What it is |
|---|---|---|---|
| 1 | **CVSE compliance calendar** | "Fleets call us late for inspections." | Rule-based due dates per unit from BC's inspection intervals. Recurring revenue with a compliance hook |
| 2 | **Due-soon service board** | "We chase fleet oil changes by hand." | Each unit's km-per-day rate from its last odometer readings, turned into a next-due date and km |
| 3 | **Declined-work pipeline** | "We lose the work customers decline." | Declined repair-order lines, aged and valued, with follow-up status |
| 4 | **Supplier invoice ↔ repair order margin check** | "Are we billing for everything we buy?" | Parse NAPA and tire supplier invoices, match each part to a repair-order line, and flag parts never billed, core credits never claimed, and margins below the floor |

## Tier 2: next

These build on the Tier 1 data.

| # | Use case | Notes |
|---|---|---|
| 5 | **Read-only fleet portal** | Each fleet sees its units, what's due, open estimates and invoices. Reuses #1, #2 and invoice data |
| 6 | **Tire changeover season forecast** | Demand peaks in October–November and March–April. Forecast from last season's bookings plus stored-set counts, and use it to drive pre-booking campaigns |
| 7 | **Tire storage rack tracker** | A tag per set, a rack and slot, and a pickup reminder. Protects the free-storage perk |
| 8 | **Supplier price-change alerts** | A cheap follow-on to #4 once invoice lines are structured |
| 9 | **Warranty recovery tracker** | High value *only if* the shop files parts-warranty claims with suppliers today. Confirm first |

## Tier 3: later

These need more data, contracts or process changes.

| # | Use case | What it waits on |
|---|---|---|
| 10 | Fleet contract terms extraction and invoice compliance | A few real fleet contracts or rate agreements |
| 11 | Cost per km and downtime per unit | Reliable odometer data from #0 |
| 12 | Failure patterns by make, model and component | Consistent repair-order coding |
| 13 | Estimate-approval cycle time | Approval timestamps being captured |
| 14 | Review themes | Nothing, but the value is low. A monthly summary is enough |

## Don't build

- **Custom service reminders and a courtesy-car calendar.** Shop management systems and
  TireConnect usually include these. Check what is already paid for before building anything.
- **Machine-learning failure prediction without telematics.** One shop's repair history is far too
  small to predict component failures. If fleet customers ask for it, partner with a telematics
  provider (Geotab, Samsara, Fleetio, Ford Pro) and ingest their feed. Don't build a model.

## Where each piece gets built

- **This repo (TypeScript, Effect UI):** prototype views on synthetic data, starting with the
  compliance board (#1), the declined-work pipeline (#3) and the margin-leakage report (#4).
- **The analytics repo (Databricks):** ingestion, the canonical tables, document parsing and
  extraction, metric views, dashboards and a Genie space. See [document use cases](/use-cases-documents)
  and the [data model](/data-model) for the platform pieces.
