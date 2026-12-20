// The prospect score (#37): a whole-number rank from 0 to 100 for one prospect. It is a pure
// function of the prospect, its scoring signals and a reference date, and it has three parts that
// are each shown with their reasons:
//
//   fit (0 to 40): does the work Holm's does match the fleet?
//   signal (0 to 40): dated public events that suggest a switch, decayed over each type's window.
//   proximity (0 to 20): how far the prospect is from the shop.
//
// Every number the score uses is in WEIGHTS below. docs/adr/0002-prospect-score.md explains them in
// words, and the fit weighting is an owner decision. The score says what a prospect looks like on
// paper. It does not know that a fleet is shopping for a shop.

import type { CatalogueEntry as CatalogueRecord, Link, Prospect, Signal } from "./Findings"

// The date the committed ranking is computed on. Scores move with the calendar, so the ranking
// is always computed on this date and re-run when it changes.
export const REFERENCE_DATE = "2026-12-20"

// How many top prospects the Switch signals page lists, with their drafts. Every ranked row carries
// an opener anyway, because the data contract types opener as text.
export const TOP_OPENERS = 15

export const WEIGHTS = {
  fit: {
    max: 40,
    fleetSizeMax: 15,
    vehicleTypeMax: 15,
    cvseMax: 10,
    // The fleet size is the midpoint of the estimated range. Small fleets get a little less, because
    // a fleet account needs a dedicated manager and a steady stream of units. Very large fleets get
    // less, because they often run their own shops.
    fleetSizeBands: [
      { below: 5, points: 6 },
      { below: 30, points: 15 },
      { below: 60, points: 12 },
      { below: 120, points: 8 },
      { below: Infinity, points: 4 }
    ],
    // A size estimate with low confidence can earn at most this many fleet-size points.
    lowConfidenceFleetCap: 8,
    // CVSE (BC commercial vehicle safety) inspection likelihood, from the research.
    cvsePoints: { high: 10, medium: 5, low: 0 }
  },
  signal: {
    max: 40,
    // Added to the signal part when the prospect is near a competitor that may be listed for sale.
    // The listing is unconfirmed, so this is proximity only.
    // It comes from distance alone, so it is kept small.
    nearbyListedBonus: 2
  },
  proximity: {
    max: 20,
    // A prospect within a band's distance (km) gets its points. Beyond the last band, zero.
    bands: [
      { withinKm: 2, points: 20 },
      { withinKm: 5, points: 15 },
      { withinKm: 10, points: 10 },
      { withinKm: 15, points: 6 },
      { withinKm: 25, points: 3 }
    ]
  }
} as const

// The records below are the decoder's types (src/domain/Findings.ts), so the score can only read
// what the decoder accepts. The score reads only the fields named here.

// A prospect. Set near_listed_competitor by the ranking, from a nearby_fleet link to a competitor
// that has an in-window listing.
export type ProspectInput = Pick<
  Prospect,
  | "prospect_id"
  | "name"
  | "area"
  | "sector"
  | "distance_km"
  | "fleet_size"
  | "vehicle_types"
  | "cvse_likelihood"
  | "likely_existing_account"
> & { readonly near_listed_competitor?: boolean }

// A signal the score can use: its type's catalogue values joined to the signal itself.
export interface ScoringSignal {
  readonly type: string
  readonly event_date: string
  readonly strength: number
  readonly base_strength: number
  readonly window_months: number
  readonly availability?: CatalogueRecord["availability"]
}

// A signal as the research records it (research/switch-signals/signals.json).
export type SwitchSignal = Signal

// A catalogue type, with the values the score uses. A type marked not_available is never counted.
export type CatalogueEntry = Pick<CatalogueRecord, "type" | "base_strength" | "window_months" | "availability">

export type ProspectLink = Pick<Link, "prospect_id" | "competitor_id" | "kind">

export interface ScoreResult {
  readonly total: number
  readonly fit: number
  readonly signal: number
  readonly proximity: number
  readonly reasons: ReadonlyArray<string>
}

export interface RankedProspect {
  readonly prospect_id: string
  readonly total: number
  readonly fit: number
  readonly signal: number
  readonly proximity: number
  readonly why_now: string
  readonly opener: string
  readonly reasons: ReadonlyArray<string>
}

export interface RankInput {
  readonly prospects: ReadonlyArray<ProspectInput>
  readonly signals: ReadonlyArray<SwitchSignal>
  readonly catalogue: ReadonlyArray<CatalogueEntry>
  readonly links: ReadonlyArray<ProspectLink>
  readonly reference_date: string
}

// Vehicle types, matched in order. The first rule that matches a type gives its fit. The points
// say how well Holm's can serve that kind of unit (see the ADR for why).
const VEHICLE_RULES: ReadonlyArray<{ readonly match: RegExp; readonly name: string; readonly points: number }> = [
  { match: /tow|recover/i, name: "tow or recovery units", points: 8 },
  { match: /rental/i, name: "rental units", points: 8 },
  { match: /bus|coach/i, name: "buses", points: 3 },
  { match: /van/i, name: "vans", points: 15 },
  { match: /tractor/i, name: "tractors", points: 4 },
  { match: /trailer/i, name: "trailers", points: 12 },
  { match: /truck|straight|5-ton/i, name: "medium trucks", points: 13 }
]
const UNSTATED_VEHICLE = { name: "types not stated", points: 5 }

export const vehicleCategory = (type: string): { readonly name: string; readonly points: number } =>
  VEHICLE_RULES.find((rule) => rule.match.test(type)) ?? UNSTATED_VEHICLE

const DAY_MS = 86_400_000

const daysBetween = (from: string, to: string): number =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS

// The first day of a window of calendar months back from the reference date. It is the same rule the
// research test uses (setUTCMonth on the date), so the score and the ledger count the same events.
export const windowStart = (referenceDate: string, months: number): string => {
  const start = new Date(`${referenceDate}T00:00:00Z`)
  start.setUTCMonth(start.getUTCMonth() - months)
  return start.toISOString().slice(0, 10)
}

const TYPE_LABEL: Readonly<Record<string, string>> = {
  fleet_hiring: "Fleet hiring",
  in_house_mechanic_role: "Mechanic role posted",
  prospect_ownership_change: "Ownership change",
  provider_complaint: "Complaint about a provider",
  new_business_or_location: "New business or site",
  development_or_permit: "Development or permit",
  registry_change: "Registry change",
  competitor_closed: "Competitor closed",
  competitor_sold_or_listed: "Competitor listed for sale",
  competitor_ownership_change: "Competitor changed owner",
  competitor_lost_cvse: "Competitor lost CVSE status"
}

const labelOf = (type: string): string => TYPE_LABEL[type] ?? type

// The recency decay. A signal counts from its event date to the end of its window. It is worth
// its full value on the day it happens and nothing at the end of the window. Events after the
// reference date have not happened yet, so they do not count. The window is calendar months back, and
// its first day (the cutoff) is inside it, as in the research rule.
export interface SignalValue {
  readonly ageDays: number
  readonly windowDays: number
  readonly inWindow: boolean
  readonly recency: number
  readonly value: number
}

export const signalValue = (signal: ScoringSignal, referenceDate: string): SignalValue => {
  const ageDays = daysBetween(signal.event_date, referenceDate)
  const windowDays = daysBetween(windowStart(referenceDate, signal.window_months), referenceDate)
  const inWindow = ageDays >= 0 && ageDays <= windowDays
  const recency = inWindow ? 1 - ageDays / windowDays : 0
  const value = inWindow ? signal.base_strength * signal.strength * recency : 0
  return { ageDays, windowDays, inWindow, recency, value }
}

const round3 = (n: number): string => n.toFixed(3)

interface Evaluation extends ScoreResult {
  readonly strongest: { readonly signal: ScoringSignal; readonly value: number } | undefined
}

const evaluate = (
  prospect: ProspectInput,
  signals: ReadonlyArray<ScoringSignal>,
  referenceDate: string
): Evaluation => {
  const reasons: Array<string> = []

  // fit
  const { fleet_size: size } = prospect
  const midpoint = (size.min + size.max) / 2
  const band = WEIGHTS.fit.fleetSizeBands.find((b) => midpoint < b.below)
  let fleetPoints = band?.points ?? 0
  const capped = size.confidence === "low" && fleetPoints > WEIGHTS.fit.lowConfidenceFleetCap
  if (capped) fleetPoints = WEIGHTS.fit.lowConfidenceFleetCap
  const sizeText = size.min === size.max ? `${size.min}` : `${size.min} to ${size.max}`
  reasons.push(
    `Fleet of ${sizeText} (${size.confidence} confidence): ${fleetPoints} of ${WEIGHTS.fit.fleetSizeMax} fleet-size points` +
      (capped ? `, capped because the size is a low-confidence estimate.` : `.`)
  )

  const categories = prospect.vehicle_types.map(vehicleCategory)
  const pool = categories.length > 0 ? categories : [UNSTATED_VEHICLE]
  const vehicleAverage = pool.reduce((sum, c) => sum + c.points, 0) / pool.length
  const vehiclePoints = Math.round(vehicleAverage)
  const names = pool.map((c) => `${c.name} (${c.points})`).join(", ")
  const tractorsPresent = pool.some((c) => c.name === "tractors")
  reasons.push(
    `Vehicle types: ${names}. ${vehiclePoints} of ${WEIGHTS.fit.vehicleTypeMax} points, the average of each type's fit.` +
      (tractorsPresent
        ? ` Tractors fit least: Holm's is a general shop, not a heavy-duty tractor specialist.`
        : ``)
  )

  const cvsePoints = WEIGHTS.fit.cvsePoints[prospect.cvse_likelihood]
  reasons.push(`CVSE inspection likelihood ${prospect.cvse_likelihood}: ${cvsePoints} of ${WEIGHTS.fit.cvseMax} points.`)

  const fit = fleetPoints + vehiclePoints + cvsePoints

  // signal: each in-window signal adds a share of what is left, so repeat signals never sum past the cap
  let remaining = 1
  let strongest: { signal: ScoringSignal; value: number } | undefined
  for (const signal of signals) {
    const v = signalValue(signal, referenceDate)
    const label = labelOf(signal.type)
    if (signal.availability === "not_available") {
      reasons.push(`${label} is not available from public sources, so it counts 0.`)
      continue
    }
    if (!v.inWindow) {
      const reason = v.ageDays < 0
        ? `${label} on ${signal.event_date} is after the reference date and does not count.`
        : `${label} on ${signal.event_date} is outside its ${signal.window_months}-month window: counts 0.`
      reasons.push(reason)
      continue
    }
    remaining *= 1 - v.value
    if (strongest === undefined || v.value > strongest.value) strongest = { signal, value: v.value }
    reasons.push(
      `${label} on ${signal.event_date}, ${Math.round(v.ageDays)} of ${Math.round(v.windowDays)} window days: ` +
        `base ${signal.base_strength} x evidence ${signal.strength} x recency ${v.recency.toFixed(2)} = ${round3(v.value)}.`
    )
  }
  const combined = Math.round(WEIGHTS.signal.max * (1 - remaining))
  const bonus = prospect.near_listed_competitor === true ? WEIGHTS.signal.nearbyListedBonus : 0
  const signal = Math.min(WEIGHTS.signal.max, combined + bonus)
  reasons.push(
    `Signals combined: ${combined} of ${WEIGHTS.signal.max} points.` +
      (bonus > 0
        ? ` Near a competitor that may be listed for sale (the listing is unconfirmed; proximity only): +${bonus} points. A fleet near a shop is not evidence that it is a customer.`
        : ``)
  )

  // proximity
  const km = prospect.distance_km
  const proximity = WEIGHTS.proximity.bands.find((b) => km <= b.withinKm)?.points ?? 0
  reasons.push(`${km} km from the shop: ${proximity} of ${WEIGHTS.proximity.max} points.`)

  return { total: fit + signal + proximity, fit, signal, proximity, reasons, strongest }
}

// The score of one prospect. The three parts are whole numbers, their maxima are in WEIGHTS, and
// they add to the total.
export const score = (
  prospect: ProspectInput,
  signals: ReadonlyArray<ScoringSignal>,
  referenceDate: string
): ScoreResult => {
  const { total, fit, signal, proximity, reasons } = evaluate(prospect, signals, referenceDate)
  return { total, fit, signal, proximity, reasons }
}

// The draft opener. It is a draft for the owner to read and edit. It is never sent. It uses plain
// words, no dashes and no scare words. It leads with CVSE inspections where CVSE fits, and
// otherwise with the van and medium-truck service. It claims only what the brand brief's proof list
// supports: a fleet that runs vans or medium trucks is offered a courtesy car, "subject to
// availability", as the brief words it.
export const draftOpener = (prospect: ProspectInput): string => {
  const names = new Set(prospect.vehicle_types.map((type) => vehicleCategory(type).name))
  const cvseFits =
    prospect.cvse_likelihood === "high" &&
    (names.has("trailers") || names.has("medium trucks") || names.has("tractors"))
  const vansOrMedium = names.has("vans") || names.has("medium trucks")
  const lead = cvseFits
    ? "We do CVSE inspections for trailers and trucks."
    : vansOrMedium
      ? "We service vans and medium trucks, Ford Transit and Sprinter vans included."
      : "We service trailers, light trucks and vans, and we do CVSE inspections."
  const courtesy = vansOrMedium
    ? " We also have courtesy cars, subject to availability, so nobody is stranded while a unit is in."
    : ""
  return `Hi ${prospect.name} team. This is Holm's Mechanical, a NAPA AUTOPRO shop in Tilbury. ${lead}${courtesy} Would a short call this week suit you?`
}

const whyNow = (prospect: ProspectInput, evaluation: Evaluation, referenceDate: string): string => {
  const nearby =
    prospect.near_listed_competitor === true
      ? " It is also near a competitor that may be listed for sale (the listing is unconfirmed; proximity only)."
      : ""
  const strongest = evaluation.strongest
  if (strongest !== undefined) {
    const { signal } = strongest
    const days = Math.round(daysBetween(signal.event_date, referenceDate))
    const when = `on ${signal.event_date}, ${days} days before the reference date`
    const phrase = (() => {
      switch (signal.type) {
        case "fleet_hiring":
          return `Posted a fleet role ${when}. Hiring shows growth or restaffing, not a decision to change shop.`
        case "in_house_mechanic_role":
          return `Posted a mechanic role ${when}. It may be building its own shop, so it may not outsource.`
        case "prospect_ownership_change":
          return `Changed hands ${when}. A new owner may consolidate its maintenance.`
        case "new_business_or_location":
        case "development_or_permit":
          return `A new site or permit nearby ${when}. That can mean a new tenant.`
        case "provider_complaint":
          return `A public complaint about its provider ${when}.`
        default:
          return `${labelOf(signal.type)} ${when}.`
      }
    })()
    return phrase + nearby
  }
  const km = prospect.distance_km
  return `No dated signal in its window. Fit ${evaluation.fit} of ${WEIGHTS.fit.max} and ${km} km away.${nearby}`
}

// Ranks the prospects that are not likely existing accounts, highest total first. A tie goes to
// the nearer prospect, then to the id. Each row carries its parts, its reasons, a why-now line and a
// draft opener. A catalogue type marked not_available scores nothing anywhere in the ranking.
export const rankProspects = (input: RankInput): ReadonlyArray<RankedProspect> => {
  const catalogue = new Map(input.catalogue.map((entry) => [entry.type, entry]))
  const toScoring = (signal: SwitchSignal): ScoringSignal => {
    const entry = catalogue.get(signal.type)
    if (entry === undefined) throw new Error(`no catalogue entry for signal type ${signal.type}`)
    return {
      type: signal.type,
      event_date: signal.event_date,
      strength: signal.strength,
      base_strength: entry.base_strength,
      window_months: entry.window_months,
      availability: entry.availability
    }
  }

  const listedCompetitors = new Set(
    input.signals
      .filter((s) => s.subject.kind === "competitor" && s.type === "competitor_sold_or_listed")
      .filter((s) => {
        const scoring = toScoring(s)
        return scoring.availability !== "not_available" && signalValue(scoring, input.reference_date).inWindow
      })
      .map((s) => s.subject.id)
  )
  const nearListed = (prospectId: string): boolean =>
    input.links.some(
      (link) =>
        link.prospect_id === prospectId && link.kind === "nearby_fleet" && listedCompetitors.has(link.competitor_id)
    )

  const scored = input.prospects
    .filter((prospect) => !prospect.likely_existing_account)
    .map((prospect) => {
      const withNearby: ProspectInput = { ...prospect, near_listed_competitor: nearListed(prospect.prospect_id) }
      const signals = input.signals
        .filter((s) => s.subject.kind === "prospect" && s.subject.id === prospect.prospect_id)
        .map(toScoring)
      return { prospect: withNearby, evaluation: evaluate(withNearby, signals, input.reference_date) }
    })

  scored.sort(
    (a, b) =>
      b.evaluation.total - a.evaluation.total ||
      a.prospect.distance_km - b.prospect.distance_km ||
      (a.prospect.prospect_id < b.prospect.prospect_id ? -1 : a.prospect.prospect_id > b.prospect.prospect_id ? 1 : 0)
  )

  return scored.map(({ prospect, evaluation }) => ({
    prospect_id: prospect.prospect_id,
    total: evaluation.total,
    fit: evaluation.fit,
    signal: evaluation.signal,
    proximity: evaluation.proximity,
    why_now: whyNow(prospect, evaluation, input.reference_date),
    opener: draftOpener(prospect),
    reasons: evaluation.reasons
  }))
}
