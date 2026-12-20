---
title: "Shop operations use cases: declined work, tire season and storage"
summary: "Where automation pays at Holm's Mechanical's service desk: following up declined work, planning the tire changeover rush, and tracking stored tire sets. Also covers which features to leave to tools the shop already pays for."
date: 2026-12-19
tags: shop-ops, tires, scheduling, declined-work, kpis, use-cases
draft: false
---

# Shop operations use cases

This page covers retail customers and the service desk: booking, tires, storage, courtesy cars,
reminders and reviews. The guiding rule is **don't rebuild what the shop management system or
TireConnect already does**. Build only where the data exists and nobody is using it.

## What we know about the shop's tools

- **Booking:** a TireConnect widget, loaded on both the homepage and the booking page. It is a
  request form with fields for name, contact, service type, and vehicle make, model and year. It
  doesn't offer live slots. TireConnect documents real-time appointment webhooks, not a bulk
  export.
- **Shop management system:** unknown. It holds the repair orders, declined work and odometer
  readings, and finding out which one it is comes first (see the
  [questions for the owner](/questions-for-the-owner)).
- **Digital vehicle inspection:** customers describe emailed reports with photos and notes. Which
  product sends them isn't named.

## 3. Declined-work pipeline (Tier 1)

- **Problem:** "Customers decline work at the counter and we never follow up."
- **Data:** repair-order lines marked declined, with an amount and a date. Most shop systems record
  this, but it needs checking.
- **Approach:** a weekly list of declined items aged by 30, 60 and 90 days and valued in dollars.
  The follow-ups go out through whatever messaging the shop already uses.
- **Prototype view:** a pipeline board grouped by age, with total dollars per column. Each card
  shows the vehicle, the item, the amount, the follow-up count and a "follow up" action.
- **Evidence (vendor data, directional):** shops that log declined work by hand follow up on only a
  small share of it. Automated reminders convert a meaningful fraction within 30 days.
- **Databricks:** optional. A scheduled SQL view and a Genie question are enough.
- **Effort:** medium. **Value:** high, the most direct revenue lever on this page.

## 6. Tire changeover season forecast (Tier 2)

- **Problem:** "October buries us."
- **Why it's seasonal:** BC requires winter tires or chains on designated highways from October 1.
  The end date (March 31 or April 30) varies by route and has changed between years, so check the
  current [DriveBC guidance](https://www2.gov.bc.ca/assets/gov/driving-and-transportation/driving/winter/pdfs/wintertiresinbc_handout.pdf).
  Demand clusters in October to early November, and again in March and April.
- **Approach:** a weekly forecast from last season's changeover bookings plus the count of stored
  sets due to come out. Pre-book customers with stored sets before the rush, and cap changeovers per
  day.
- **Prototype view:** a season calendar of forecast versus booked changeovers per day against bay
  capacity, plus a list of stored-set customers not yet booked.
- **Databricks:** not needed. SQL or a spreadsheet does this.
- **Effort:** small to medium. **Value:** high, twice a year.

## 7. Tire storage rack tracker (Tier 2)

- **Problem:** "Where is this customer's set?" Storage is free for customers who spend at least $500
  a year. Sets are tagged and kept climate-controlled.
- **Approach:** a QR tag per set, recording rack, slot, tread depth, season and the last visit,
  plus a pickup reminder.
- **Prototype view:** a rack map coloured by status (stored, out, overdue pickup), with search by
  plate or customer.
- **Databricks:** not needed.
- **Effort:** small. **Value:** medium. It protects a perk that brings customers back.

## 14. Review themes (Tier 3)

The shop has 113 Google reviews at 4.7 stars. A monthly summary of themes and quotes would be
cheap. A monthly `ai_query` over exported reviews would do, and so would reading them. The value is
low.

## Don't build

| Idea | Why not |
|---|---|
| Custom service-due reminders | Shop management systems ship this. Turn it on and feed it odometer data |
| Courtesy-car calendar | There are 15+ cars reserved at booking. Check the DMS or TireConnect for a loaner module first |

## KPIs to put on a dashboard once the data flows

These benchmarks come from vendor and trade sources with mixed dates, so treat them as directional:

| KPI | Benchmark | Source |
|---|---|---|
| Average repair order (ARO) | about $630–650 | [Tekmetric Index](https://results.tekmetric.com/), early 2026 |
| Car count | about 90–125 per month | Tekmetric Index |
| Effective labour rate | about $135–142 per hour | Tekmetric Index |
| Technician efficiency | 80–99% (flat-rate hours ÷ clocked hours) | AutoZone KPI handbook (older) |

Add these too: the declined-work conversion rate, the comeback rate, and changeovers per day during
peak season.
