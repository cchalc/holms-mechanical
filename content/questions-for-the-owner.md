---
title: "Questions for the owner"
summary: "Seven questions whose answers decide which automation use cases go first at Holm's Mechanical, and why each one matters."
date: 2026-12-19
tags: discovery, questions, automation, roadmap
draft: false
---

# Questions for the owner

The [roadmap](/automation-roadmap) is ranked on what the public website shows. These questions
confirm or reorder it. They are ordered by how much each answer changes the plan.

| # | Question | Why it matters | It changes… |
|---|---|---|---|
| 1 | **Which shop management system holds repair orders and invoices? Can it export on a schedule, or does it have an API?** | Every use case reads repair-order data | Whether Tier 0 is a week or a quarter |
| 2 | **Is odometer recorded on every repair order? Are GVW and body type recorded for fleet units?** | The due-soon board and the CVSE intervals depend on them | Whether #1 and #2 start now or after a process change |
| 3 | **How many fleet accounts and units are there, and how many units are CVSE-inspected here?** | It sizes the compliance and portal opportunity | The rank of #1 and #5 |
| 4 | **Do supplier invoices (NAPA, tires) arrive as PDF, paper or CSV/EDI? Does anyone reconcile them against repair orders today?** | CSV skips document parsing. If nobody reconciles today, the leakage check finds money no one is looking for | The effort, and the value, of #4 |
| 5 | **Are parts-warranty claims filed with suppliers today, and where?** | Recovery only matters if claims exist | Whether #9 stays on the list |
| 6 | **Do any fleet customers have written contracts or rate agreements?** | Contract extraction needs contracts | Whether #10 moves up |
| 7 | **Which tools already send reminders, inspection reports and loaner bookings?** | We don't rebuild what's already paid for | It confirms the don't-build list |

Ask for one more thing alongside these: **10–20 redacted sample documents** (supplier invoices, one
fleet agreement, one warranty response). Real layouts reveal extraction problems that synthetic
documents don't.
