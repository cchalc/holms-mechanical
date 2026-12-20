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
and that needs repeated postings over time, so no dropped role is counted yet. The catalogue's
`in_house_mechanic_role` entry carries this rule, and that type is marked not available, so a posted
role cannot count.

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
window. The window is calendar months back from the reference date, and its first day, the cutoff,
is still inside it: six months back from 2026-12-20 starts on 2026-06-20. That is the rule the
research test uses. Signals from after the reference date do not count, and expired signals count 0. The
in-window signals combine so that each adds a share of what is left. Two weak postings count more
than one, but they never add up past 40. A prospect near a competitor that may be listed for sale
gets a bonus of 2 points in the signal part. The listing is unconfirmed. That bonus comes from
distance alone, so it is small, and the reasons label it as proximity only.

**Proximity, 0 to 20.** Within 2 km scores 20. Within 5 km scores 15, within 10 km 10, within 15 km
6, and within 25 km 3. Beyond 25 km scores 0.

**Exclusion.** A prospect with `likely_existing_account` set is left out of the ranking.

**Ties.** The nearer prospect ranks higher, then the id.

**Why-now and openers.** Each row has a why-now line. It comes from the strongest in-window signal,
or from fit and distance when there is none. Every row also has a draft opener, because the data
contract types `opener` as text. The Switch signals page shows the top 15. Openers are plain drafts
for the owner and are never sent. They lead with the CVSE calendar where CVSE fits, or with van and
medium-truck service otherwise. A fleet that runs vans or medium trucks is offered a courtesy car,
"subject to availability", as the brand brief words it.

### Properties

These hold for every generated input, and are tested in `test/domain/ProspectScore.property.test.ts`:
the total stays within 0 to 100; adding an in-window signal never lowers the score; a newer signal
of the same type scores at least as high as an older one; a closer prospect scores at least as high
as an identical farther one; the parts sum to the total; an expired signal contributes nothing;
and likely existing accounts never appear in the ranking.

## Consequences

- **The signal part is small today.** Its values depend on the evidence grades of the signals found.
  A hiring posting is worth at most about 1.4 points, fading to zero within six months, and the MCL
  McGill ownership change is worth 8. So for now the ranking is mostly fit and distance. The page
  says so rather than hiding it.
- **Hiring shows growth, not a shopping decision.** A posted driver or fleet role means a fleet is
  growing or restaffing. It is a reason to call, not evidence of a switch. The page says this, and
  the why-now text repeats it.
- **Tractor-and-trailer carriers rank in the middle.** 30 of the 52 prospects run tractors and
  trailers only. Averaging the vehicle types gives them 8 of 15, where a van or truck fleet gets 13
  to 15. Their median rank is 24 of 52, yet 13 of the top 15 still include tractors, because distance
  and CVSE carry most of the score. This is the main place where the owner's view should change the
  result.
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

## Other owner decisions

The owner decides these too. Each one is set in the code or the catalogue, and changing it changes
the ranking. The owner's answer goes into the code and this ADR in one commit.

1. **The +2 bonus for being near a listed competitor.** Set in `WEIGHTS.signal.nearbyListedBonus`. It
   applies to 20 fleets within 5 km of the Newton listing, on distance alone. Keep it at 2, raise it,
   or remove it. The listing is not confirmed to be the same business as the DealStream listing, and
   its buyer is unknown.
2. **The proposed windows.** Set in the catalogue. The prospect ownership change window (24 months)
   is in use: it scores the MCL McGill change. The registry change window (24 months) and the
   in-house mechanic role window (6 months) score nothing yet, because no source has produced a signal
   of either type. The owner set no window for prospects, registry changes or mechanic roles.
3. **The posted-mechanic-role rule.** A posted mechanic role is context, not a switch signal. Only a
   dropped role counts, and that needs repeat Job Bank snapshots. Acme Transport's postings
   (2026-08-01 and 2026-09-24) are therefore neither counted nor scored. The owner should confirm the
   rule, and whether its 6-month window stands.

## Data notes for the 2026-12-20 ranking

- 52 prospects are ranked. None is marked as an existing account, so the exclusion removes none.
- 10 signals are in their windows. Eight are fleet hiring postings, each worth at most about 1.4
  points and fading to zero within six months. One is the MCL McGill ownership change, worth 8
  points. The Newton listing is a competitor signal, so it adds no points to a prospect. It adds the
  2-point bonus to 20 nearby fleets.
- Totals run from 23 to 58. 6 of the 52 have a dated in-window signal (the highest is 8, MCL McGill); another 17 score only the 2-point Newton bonus, which is distance, not a signal; the order is set mostly by fit and distance. The other 29 score zero on signal.
- Four catalogue types are marked not available: competitor ownership change, new business or
  location, in-house mechanic role, and provider complaint. They count nothing, and the data holds no
  signal of those types.
- By vehicle mix: 30 prospects run tractors and trailers only (median rank 24 of 52), 4 run tractors
  only (median 10.5), 16 run no tractors (median 41.5; many are small tow, rental and courier fleets),
  and 2 mix tractors with vans or trucks.

## Limits

- The score ranks what public data shows. It does not show that a fleet is shopping.
- Fleet sizes and vehicle types are estimates from the research. Low-confidence sizes are capped.
- A missed job posting makes a prospect look quieter than it is, because the signal data is only
  as complete as the searches behind it.
- The weights are a first version for the owner to test against real calls.
