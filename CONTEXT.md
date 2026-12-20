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
| **Segment** | A group of likely customers who share the reasons they would choose the shop, such as Tilbury workers, local households or hard-to-serve owners. Marketing copy may say "customer group" | audience, persona (personas are the research hypotheses inside a segment) |
| **Channel play** | One way to reach a segment through one channel, rated by evidence strength and cost tier | tactic, campaign (a campaign runs several plays) |
| **Cost tier** | Whether a channel play is free or paid. Paid plays are labelled "when you're ready" while the kickstart is free only | |
| **Evidence strength** | How well public sources back a claim or a channel play: strong, moderate or weak | confidence (reserve that for estimates) |
| **Fleet universe** | Every business within about 25 km driving of the shop that runs vehicles the shop can service | market, territory |
| **Prospect** | A business in the fleet universe that is not a known fleet account. Businesses that public fleet reviews of the shop suggest are already customers are marked "likely existing account" and left out of the ranking | lead (a lead has shown interest), customer |
| **Fleet competitor** | A shop that services fleets in Delta, Richmond or Surrey: truck, heavy-duty, mobile or fleet-focused | |
| **Switch signal** | A dated public event that suggests a fleet may change its maintenance provider. It counts only within its window: 24 months for a fleet competitor closing, being sold or losing CVSE status; 12 months for a complaint; 6 months for hiring, a new tenant or a permit | trigger, intent |
| **Probable customer** | A prospect that a public mention (a review, case study, sponsorship or vehicle photo) ties to a fleet competitor. Without that mention, the prospect is only a **nearby fleet** | customer of (never stated as fact) |
| **Prospect score** | A 0–100 rank made of fit, switch signals with recency, and proximity. Each part is shown | lead score |
| **Research topic** | One folder under `research/` that holds a self-contained ledger and the records of one question, such as `why-tilbury`. Only the topics the data contract names are read | dataset, study |
| **Ledger** | A research topic's sources, evidence and claims. Every claim cites a registered source, and every record that states a fact cites a claim in its own topic | database, evidence store |
| **Findings** | The research answers on `/findings`: the two headline answers and the headline numbers, built from the research topics. An answer with no data reads as research in progress | results, report |
