---
title: "Fleet use cases: compliance, due-soon service and a fleet portal"
summary: "What automation can do for Holm's Mechanical's fleet customers (contractors, service vans, delivery trucks), grounded in BC's CVSE inspection rules and the data a shop actually records."
date: 2026-12-19
tags: fleet, cvse, predictive-maintenance, portal, use-cases
draft: false
---

# Fleet use cases

The fleet page promises "one fleet, one contact, one clear system". That means a dedicated Fleet
Manager, preventative maintenance schedules, detailed estimates for quick approval, fleet tracking
and organised invoicing. Customers are contractors, service vans and delivery trucks across Delta,
Ladner and Tsawwassen. The shop also services trucks, trailers, Sprinter and Transit vans, diesels
and RVs, and performs CVSE inspections.

Most of that promise is coordination work, which software can carry. The automation below makes the
Fleet Manager faster and more visible to the customer. It does not replace them.

## BC rules that make compliance a product

From the BC Motor Vehicle Act Regulations, Division 25, and CVSE bulletins:

- A commercial vehicle inspection certificate runs **6 months** by default.
- It runs **12 months** for several categories, including ordinary commercial trailers and most
  commercial vehicles of 8,200–17,300 kg that aren't buses, taxis or logging trucks.
- **Dump and logging trailers stay semi-annual** (CVSE Bulletin 07-13).
- A truck and its trailer can be on different cycles.
- Owners keep inspection and repair records for roughly three years. Verify the exact retention
  term against the regulation text before relying on it.

Sources: [MVA Regulations Div 25](https://www.bclaws.gov.bc.ca/civix/document/id/loo109/loo109/26_58_07),
[CVSE Bulletin 07-13](https://www.cvse.ca/vehicle_inspections/PDF/130709_bulletin_07-13_intervals_trailers.pdf),
[CVSE NSC course, module 4](https://www.cvse.ca/nsc-Course/mod4/m4_008.html).

Every inspected unit therefore has a known due date, months ahead. A shop that tells fleets before
the due date wins the inspection, and usually the repairs it turns up.

## 1. CVSE compliance calendar (Tier 1)

- **Problem:** "Fleets call us late, or go elsewhere when a decal expires."
- **Data:** a unit registry (VIN, class, GVW, body type) and the last inspection date. The date is in
  inspection records. GVW and body type often aren't captured yet.
- **Approach:** rules, not ML. Each unit gets an interval from its class, and the next due date is
  the last inspection date plus that interval.
- **Prototype view:** a compliance board with overdue, 30-, 60- and 90-day buckets. Each row shows
  the unit, the fleet, the decal expiry and a "contact fleet" action.
- **Databricks:** a Delta table plus a SQL view, an AI/BI dashboard, and a Genie question ("which
  units are due this month?").
- **Effort:** small. **Value:** high.
- **Risk:** misclassifying a unit's interval. Show the rule that applied on every row.

## 2. Due-soon service board (Tier 1)

This is the realistic form of "predictive maintenance" for a shop without telematics.

- **Problem:** "We chase fleet oil changes and PM services by hand."
- **Data:** an odometer reading on every repair order. It's often recorded, but not consistently.
- **Approach:** compute each unit's km-per-day rate from its last two or three readings. Combine it
  with the service interval (km or months) to forecast the next due date and km. Fleetio's reminders
  work the same way, and estimate a missing reading from the last valid one.
- **Prototype view:** unit cards showing "due in 1,200 km / about 9 days", with a queue of reminders
  to send.
- **Databricks:** SQL rules first. Bring in an MLflow-tracked forecast only if it beats the simple
  rate on held-out visits.
- **Effort:** small to medium. **Value:** high.
- **Risk:** sparse readings. The fix is the Tier 0 process change: capture odometer on every RO.

## 5. Read-only fleet portal (Tier 2)

- **Problem:** "Fleet managers phone us for status and invoices."
- **What it shows:** the account's units, upcoming due items (from #1 and #2), open estimates
  waiting for approval, inspection history and invoices.
- **Build path:** prototype it here on synthetic data. A real version would be a Databricks App over
  the gold tables, with Lakebase only if it starts accepting writes such as approvals.
- **Effort:** medium. **Value:** high, and visible to customers.
- **Risk:** authentication and customer data. Keep it read-only until both are designed properly.

## Later fleet use cases

| # | Use case | What it waits on |
|---|---|---|
| 11 | **Cost per km and downtime per unit** | Reliable odometer data plus off-road dates. Same inputs as #2 |
| 12 | **Failure patterns by make, model and component** | Consistent RO coding. `ai_classify` can normalise free-text complaints. Rare models will have tiny counts |
| 13 | **Estimate-approval tracker** | Approval timestamps captured in the DMS |

## Not now: telematics-driven prediction

True failure prediction needs live engine data (fault codes, hours, idle time) from telematics, and
volumes far beyond one shop. If a fleet customer already runs Geotab, Samsara, Fleetio or Ford Pro,
ingest that feed into the same unit table later. Don't build a failure model on repair history
alone.

## Fleet entities

FleetAccount → Unit → OdometerReading, ServiceSchedule, Inspection, RepairOrder → LineItem,
Estimate, Invoice. Fields and keys are on the [data model](/data-model) page.
