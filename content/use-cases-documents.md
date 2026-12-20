---
title: "Document use cases: invoices, contracts and warranties"
summary: "Which documents at Holm's Mechanical are worth parsing, what to extract from them, and how a Databricks pipeline would turn supplier invoices, fleet contracts and warranty paperwork into checks that recover money."
date: 2026-12-19
tags: documents, invoices, contracts, warranty, databricks, ai-functions, use-cases
draft: false
---

# Document use cases

A shop runs on paper it mostly never re-reads: supplier invoices, core credits, warranty
paperwork, fleet purchase orders and rate agreements. The value is not in digitising them. It is in
**checking them against the repair orders**, which is where money leaks.

## What the shop's own pages tell us

- **Peace of Mind warranty:** 36 months or 60,000 km, parts and labour, honoured at NAPA AUTOPRO
  shops. A claim needs the **original repair order**. The repair order is the document everything
  else links to.
- **10/400 maintenance warranty:** no charge to the customer, conditional on on-schedule maintenance
  at a NAPA AUTOPRO facility. That makes service history a warranty record too.
- **Fleet:** estimates are approved before work starts. Rates, payment terms and PM intervals aren't
  published, so they live in each fleet's own agreement.
- **Out-of-province inspection:** produces a written deficiency report and a certificate.

## Documents in, documents out

| Direction | Documents | Worth extracting? |
|---|---|---|
| Incoming | NAPA and tire-distributor invoices and statements, core charges and credits | **Yes.** This is the margin check |
| Incoming | Supplier warranty responses, RMA and credit notes | Yes, if claims are filed today |
| Incoming | Fleet contracts, rate agreements, POs | Yes, but there are few of them |
| Incoming | Insurance, leases | No. The volume is too low |
| Outgoing | Repair orders, estimates, inspection reports | No. Fix templates at the source; the DMS already holds the data |

## 4. Supplier invoice ↔ repair order margin check (Tier 1)

- **Problem:** "Are we billing for every part we buy, at the right margin?"
- **Documents:** supplier invoices, matched against repair-order line exports.
- **Fields:** supplier, invoice number, date, part number, quantity, unit cost, core charge and
  credits. From the repair order: part number, quantity and billed price.
- **Checks:**
  - a part bought but never billed;
  - a core charge with no matching credit;
  - billed margin below a floor;
  - the same part billed at different prices to different customers.
- **Effort:** medium. **Value:** high, because it is direct money recovery.
- **Shortcut:** if the supplier offers CSV or EDI invoice exports, skip document parsing for that
  supplier entirely.

## 8. Supplier price-change alerts (Tier 2)

The unit cost per part number over time, from the same invoice lines. An alert fires when a part's
cost rises past a threshold, so the shop can update its menu prices. It is cheap once #4 exists.

## 9. Warranty recovery tracker (Tier 2, confirm first)

A tracker for parts that fail under warranty, whether the supplier claim was filed, and whether the
credit arrived, aged like receivables. Its value depends entirely on whether claims are filed today.
They may live in a supplier portal rather than in documents.

## 10. Fleet contract terms and invoice compliance (Tier 3)

Extract the labour rate, approval threshold, PM intervals, payment terms and whether a PO is
required from each fleet agreement. Then check every fleet invoice against its terms. This is
valuable per account, but only worth building once a handful of real contracts exist. Treat
extracted terms as suggestions until someone signs them off.

## The Databricks pipeline

```
PDF/scan → UC Volume → Auto Loader (binaryFile)
        → ai_parse_document        (layout, text, tables)
        → ai_classify              (supplier invoice | credit note | warranty response | contract)
        → ai_extract               (schema per document type; citations + confidence)
        → silver tables            (SupplierInvoiceLine, ContractTerm, WarrantyClaim …)
        → match to RepairOrder / LineItem
        → metric views → AI/BI dashboard, alerts, Genie space
```

Notes from the documentation as of 2026-12-19. Re-check each item against the workspace before
building.

- [`ai_parse_document`](https://docs.databricks.com/aws/en/sql/language-manual/functions/ai_parse_document)
  parses PDF, image, DOCX and PPTX files into elements and tables. It needs a recent runtime (DBR
  17.3+) and a supported region. The docs also mention workspace-tier constraints, so confirm them
  for the target workspace.
- [`ai_extract`](https://docs.databricks.com/aws/en/sql/language-manual/functions/ai_extract)
  does schema-driven extraction from text or parsed output. Recent versions return citations and
  confidence scores, which is what a human-review queue needs.
- [`ai_classify`](https://docs.databricks.com/aws/en/sql/language-manual/functions/ai_classify)
  routes each document to the right extraction schema.
- [`ai_query`](https://docs.databricks.com/aws/en/sql/language-manual/functions/ai_query) accepts
  images but not PDFs, so parse first.
- [Auto Loader](https://docs.databricks.com/aws/en/ingestion/cloud-object-storage/auto-loader/)
  picks up new files from a UC Volume.
- [Metric views](https://docs.databricks.com/aws/en/uc-semantics/metric-views/) define gross margin,
  leakage dollars, warranty recovery and AR days once, for dashboards and Genie alike.

## Accuracy and privacy

- **Every extracted value keeps its source:** file, page, citation and confidence. A low-confidence
  value goes to a review queue and never into a total silently.
- **Synthetic first, then real samples.** Test the plumbing on generated PDFs. Measure accuracy on
  10–20 redacted real NAPA invoices and one real fleet agreement, because layout matters more than
  volume.
- **Customer data:** invoices and repair orders carry names, VINs, plates and addresses. Redact them
  before data leaves the shop, and keep Volume permissions tight.
- **Volume:** a single shop produces hundreds to low thousands of documents a year, so compute cost
  is negligible. The constraints are access to the exports and the dollar value of each finding.
