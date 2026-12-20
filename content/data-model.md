---
title: "Data model: one model for the shop, the fleets and the paperwork"
summary: "The canonical entities behind every Holm's Mechanical use case: the repair order at the centre, vehicles and fleets around it, and supplier documents matched to it. Also how the model would be laid out in Unity Catalog, metric views and Unity Ontology."
date: 2026-12-19
tags: data-model, unity-catalog, unity-ontology, metric-views, databricks
draft: false
---

# Data model

Every use case on the [roadmap](/automation-roadmap) reads the same few things: a vehicle, its
repair orders, the lines on them, and the paper that explains the money. The **repair order (RO)**
is the centre of the model. A warranty claim needs the original RO, a supplier invoice is checked
against RO lines, and a fleet invoice is checked against its contract.

## Entities

### Customers and vehicles

| Entity | Key fields | Relationships |
|---|---|---|
| **Customer** | `customer_id`, name, contact preference (call, text, email, video) | 1–0..1 FleetAccount; 1–N Vehicle |
| **FleetAccount** | `account_id`, billing terms, approver contacts, `portal_enabled` | 1–N Unit; 1–N Contract |
| **Vehicle / Unit** | `vin`, make, model, year, `gvw_kg`, `body_type`, `cvse_class`, `inspection_interval_months` | 1–N OdometerReading, ServiceSchedule, Inspection, RepairOrder, TireSet |
| **OdometerReading** | `vin`, `read_at`, `value_km`, `source` (visit, manual or telematics), `ro_id` | from an RO or a telematics feed |
| **ServiceSchedule** | `vin`, service type, `interval_km`, `interval_months`, last done, next due | derived for the due-soon board |
| **Inspection** | `inspection_id`, type (CVSE, out-of-province or other), performed at, result, decal expiry, document | drives the compliance calendar |

### Work and money

| Entity | Key fields | Relationships |
|---|---|---|
| **RepairOrder** | `ro_id`, `vin`, opened, closed, `odometer_km`, status, total | 1–N LineItem, Estimate, Invoice |
| **LineItem** | `line_id`, `ro_id`, type (Labour, Part, Fee, Core or Credit), part number, quantity, price, cost, status (approved or declined), complaint text | matched to SupplierInvoiceLine |
| **Estimate / Approval** | `estimate_id`, sent at, approved at, approved by, decline reason | the approval-cycle tracker |
| **Invoice → Payment** | `invoice_id`, issued, amount, terms, paid at | AR ageing for fleets |

### Purchasing, contracts and warranty

| Entity | Key fields | Relationships |
|---|---|---|
| **Supplier** | `supplier_id`, name (NAPA, tire distributors) | 1–N Part, SupplierInvoice |
| **SupplierInvoice / Line** | invoice number, date, part number, quantity, unit cost, core charge or credit | line matched to LineItem |
| **Contract / ContractTerm** | contract per FleetAccount; terms: labour rate, approval threshold, PM interval, payment terms, PO required | checked against fleet invoices |
| **Warranty** | type (Peace of Mind or 10/400), start, km and months limits, `ro_id`, `vin` | 1–N WarrantyClaim |
| **WarrantyClaim** | claim number, failed line, supplier, filed, credit received | warranty recovery tracker |

### Shop operations

Shop operations adds these entities: **Appointment** (source TireConnect or phone, bay, technician,
courtesy car), **Bay**, **Technician**, **TireSet** (size, season, tread), **StorageLocation** (rack,
slot), **CourtesyCar**, **DeclinedJob** (a view over declined LineItems with follow-up state),
**Reminder** and **Review**.

### Rules that hold across the model

- **Keys:** RO number and VIN are the stable joins across the DMS export, supplier documents and
  inspections.
- **Lineage on extracted data:** every row that came from a document carries `source_file`, `page`,
  `citation`, `confidence` and `reviewed_by`.
- **Customer data:** names, contact details and plates live in one table with restricted access.
  Analysis tables use IDs.

## Layering on Databricks

```
bronze   raw DMS exports, TireConnect webhook events, parsed documents (VARIANT)
silver   the entities above, conformed: PK/FK constraints declared in Unity Catalog
gold     views per use case: compliance_due, service_due, declined_pipeline, margin_exceptions
metrics  metric views: gross margin, leakage $, ARO, car count, declined conversion, AR days
context  Unity Ontology domains over the metric views and certified tables, for Genie
```

1. **The system of record is plain Unity Catalog tables**, in a catalog with `core` (conformed
   entities) and `docs` (document extractions) schemas. Primary and foreign keys are declared, so
   Genie and humans can see the joins.
2. **Measures are defined once as [metric views](https://docs.databricks.com/aws/en/uc-semantics/metric-views/).**
   Dashboards, alerts and Genie all read the same definitions of margin and leakage.
3. **[Unity Ontology](https://docs.databricks.com/aws/en/unity-ontology) is layered on top**, not
   built underneath. Its documentation describes a context layer for Genie built from metric views,
   domains, certified data and Genie Agents. As of 2026-12-19 it does not describe an entity
   definition language mapped onto tables. So model in tables, then organise them into ontology
   domains:
   - **Fleet:** FleetAccount, Unit, Inspection, ServiceSchedule
   - **Shop Ops:** RepairOrder, LineItem, Appointment, TireSet
   - **Purchasing:** Supplier, SupplierInvoice
   - **Warranty:** Warranty, WarrantyClaim

   Revisit this once the ontology documents how entities map to tables.

## Building it before real data arrives

Generate synthetic data first: about 300 vehicles, 30 fleet accounts, two years of repair orders,
and supplier invoices as PDFs. The TypeScript prototypes and the analytics pipeline can then both
be built against the same shapes. When the real DMS export arrives, swap the bronze source. Silver
and everything after it stay the same.
