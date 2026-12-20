# 0002. Prospect score: fit, switch signals and proximity

Status: accepted for the first ranking. The fit weighting is open for the owner to decide (see
"Owner decision" below).

Ticket: #37, under spec #24. Glossary terms: **prospect**, **switch signal**, **probable
customer**, **nearby fleet**, **prospect score** (CONTEXT.md).

## Context

The owner wants a ranked list of fleets most likely to move their maintenance to Holm's, so the
first calls go to the best prospects. Each rank must be explainable, because the owner has to
trust it and change it. The research gives three kinds of evidence:

- a fleet universe of prospects, each with a size range, vehicle types, a CVSE likelihood, a
  distance from the shop and a "likely existing account" flag (research/fleet-universe);
- a switch-signal catalogue, with a base strength and a window for each type, and the dated
  signals found on the reference date (research/switch-signals);
- nearby-fleet links from prospects to fleet competitors. No probable-customer link exists yet,
  because no public mention ties a prospect to a shop.

Holm's is a 14-bay general shop in Tilbury. It services light duty, Ford Transit and Sprinter vans,
diesel, trucks, trailers and RVs, and it does CVSE inspections. It is not a heavy-duty tractor
specialist. Most prospects are trucking carriers whose fleets are mostly tractors. Delta, Richmond
and Surrey heavy-duty shops serve those well, and very large carriers often run their own shops.

## Options

1. **Rank by signals only.** Simple, but the research has few signals, so most prospects would
   tie at zero and the rank would say nothing about fit.
2. **Rank by fit and distance only.** Honest about what can be known, but it ignores dated events,
   so a fleet that has just posted a driver role would not move up.
3. **A three-part score (chosen).** Fit (0 to 40), signal with recency (0 to 40) and proximity
   (0 to 20), summed to 100, with each part shown and reasoned. The weights are in one module.
4. **A learned or probabilistic model.** Not defensible with a few dozen prospects, no outcomes to
   fit, and no way for the owner to see why a fleet ranks where it does.

## Decision

Option 3. The score is a pure function, `score(prospect, signals, reference_date)`, in
`src/domain/ProspectScore.ts`. It returns whole-number `total`, `fit`, `signal` and `proximity`, and
`reasons`. The parts always add to the total. The ranking is computed on a fixed reference date and
committed as `research/switch-signals/ranking.json`, and a test fails if that file drifts from the
function's output. `scripts/rank-prospects.mts` writes the file.

### Which events count as switch signals

A posted mechanic role is **not** a switch signal. A fleet that posts a truck or trailer mechanic
is building its own shop, which points away from an outside provider. Only a dropped role counts,
and that needs repeated postings over time, so no dropped role is counted yet. This rule belongs
in the catalogue's notes for `in_house_mechanic_role`.

### The weights, in words

**Fit, 0 to 40.** Three parts.

- *Fleet size, up to 15.* The midpoint of the size range. Five to 29 units scores 15, the core of a
  fleet account. 30 to 59 scores 12. 60 to 119 scores 8. 120 or more scores 4, because large fleets
  often run their own shops. Fewer than 5 scores 6, too small for a fleet account. A size estimate
  with low confidence is capped at 8.
- *Vehicle types, up to 15.* Each type a fleet runs has a fit, and the fleet's score is the average
  across its types. Vans score 15, medium and straight trucks 13, trailers 12, tow and rental units 8,
  buses 3, and tractors 4. A fleet with tractors and trailers averages 8, so a tractor-heavy fleet
  fits less, while its trailer CVSE work still counts. A fleet whose types are not stated scores 5.
- *CVSE likelihood, up to 10.* High scores 10, medium 5, low 0.

**Signal, 0 to 40.** Each signal counts by its catalogue base strength times its evidence strength
times its recency. Recency is 1 on the event date and falls straight to 0 at the end of the type's
window. Signals from after the reference date do not count, and expired signals count 0. The
in-window signals combine so that each adds a share of what is left. Two weak postings count more
than one, but they never add up past 40. A prospect near a competitor that is listed for sale gets
a bonus of 2 points in the signal part. That bonus comes from distance alone, so it is small, and
the reasons label it as proximity only.

**Proximity, 0 to 20.** Within 2 km scores 20. Within 5 km scores 15, within 10 km 10, within 15 km
6, and within 25 km 3. Beyond 25 km scores 0.

**Exclusion.** A prospect with `likely_existing_account` set is left out of the ranking.

**Ties.** The nearer prospect ranks higher, then the id.

**Why-now and openers.** Each row has a why-now line. It comes from the strongest in-window signal,
or from fit and distance when there is none. The top 15 also get a draft opener. Openers are plain
drafts for the owner. They are never sent. They lead with the CVSE calendar when CVSE fits, or with
the courtesy car for van and medium-truck fleets.

### Properties

These hold for every generated input, and are tested in `test/domain/ProspectScore.property.test.ts`:
the total stays within 0 to 100; adding an in-window signal never lowers the score; a newer signal
of the same type scores at least as high as an older one; a closer prospect scores at least as high
as an identical farther one; the parts sum to the total; an expired signal contributes nothing;
and likely existing accounts never appear in the ranking.

## Consequences

- **The signal part is thin.** Its values depend on the evidence grades of the signals found, and
  each hiring posting is worth a few points at most, decaying to zero within six months. So for now
  the ranking is mostly fit and distance. The page says so rather than hiding it.
- **Hiring shows growth, not a shopping decision.** A posted driver or fleet role means a fleet is
  growing or restaffing. It is a reason to call, not evidence of a switch. The page says this, and
  the why-now text repeats it.
- **Tractor-and-trailer carriers rank high.** Many prospects are tractor-and-trailer fleets of
  modest size close to the shop, with high CVSE likelihood. Averaging the vehicle types gives them
  8 of 15 for vehicles, which is less than a trailer or van fleet but still enough for a top place.
  This is the main place where the owner's view should change the result.
- **Weights are data-backed only where the data is.** Base strengths, windows and evidence strengths
  come from the catalogue and the research ledger. The fit points are judgements about Holm's
  shop, written here so they can be argued with.
- **Probable customers are not used.** No probable-customer link exists, so the score never says a
  prospect is a customer of a competitor. A nearby fleet is not a customer.
- **Changing a weight changes the ranking.** Run `node scripts/rank-prospects.mts` and commit the new
  `ranking.json`. The test fails until both are in step.

## Owner decision: fit weighting

The fit weights are not settled and are the owner's to decide. The points are judgements about
what Holm's shop does well, and they move the list the most. The choices are:

1. **Keep the type average (current).** Tractor-and-trailer fleets score 8 of 15 for vehicles.
2. **Weight tractors heavier when they are present.** A fleet with any tractors would average
   with a heavier weight on tractor points, so tractor-heavy carriers drop further. Trailer CVSE
   work still counts. This follows the description that most trucking carriers run mostly
   tractors, but the data gives types, not counts per type, so the true mix is unknown.
3. **Count only trailers, vans and medium trucks.** Tractor-only and tractor-and-trailer fleets get
   their trailer points and nothing for tractors. This is the strictest reading of "Holm's is not a
   heavy-duty tractor specialist".

The owner should also confirm the windows that the research marks as proposals: a prospect's
ownership change (24 months) and a registry change (24 months). Both are set in the catalogue, not
in this code.

## Limits

- The score ranks what public data shows. It does not show that a fleet is shopping.
- Fleet sizes and vehicle types are estimates from the research. Low-confidence sizes are capped.
- A missed job posting makes a prospect look quieter than it is, because the signal data is only
  as complete as the searches behind it.
- The weights are a first version for the owner to test against real calls.
