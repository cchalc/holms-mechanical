# Context

The domain glossary for Holm's Mechanical (an independent auto repair and tire shop in Delta, BC)
and the automation work planned around it. Use these terms, and not synonyms, in issues, code and
content.

| Term | Meaning | Avoid |
|---|---|---|
| **Repair order (RO)** | The record of one visit: vehicle, odometer, lines of work, totals. The centre of the data model | ticket, job card |
| **Line item** | One line on an RO: Labour, Part, Fee, Core or Credit. Approved or declined | job (when meaning a line) |
| **Declined work** | Line items recommended to the customer and not approved. Revenue to follow up | lost sales |
| **Estimate** | Priced proposed work, sent for approval before the work starts | quote |
| **DMS** | The shop management system that holds ROs, invoices and customers. Not yet identified | POS, back office |
| **DVI** | Digital vehicle inspection: the photo-and-notes report emailed to customers | |
| **Fleet account** | A business customer with several vehicles and a dedicated Fleet Manager | commercial customer |
| **Unit** | A vehicle that belongs to a fleet account. Identified by VIN | asset, truck |
| **CVSE inspection** | BC Commercial Vehicle Safety and Enforcement periodic inspection. Its interval (6 or 12 months) depends on the unit's class | safety, decal check |
| **Due-soon** | A forecast next-service date and km from a unit's usage rate between odometer readings | predictive maintenance (reserve that term for telematics-driven prediction) |
| **Core charge** | A deposit charged on a part until the old part (the core) is returned for credit | |
| **Margin leakage** | Money lost between supplier invoice and customer bill: parts never billed, missed core credits, below-floor margin | |
| **ARO** | Average repair order: revenue ÷ RO count | ticket average |
| **ELR** | Effective labour rate: labour revenue ÷ labour hours billed | |
| **Changeover** | Swapping seasonal tire sets. Peaks in October–November and March–April | tire swap |
| **Stored set** | A customer's off-season tire set kept at the shop, with a rack location | |
