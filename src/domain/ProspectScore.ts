// The prospect score (#37). Stub: the signatures the tests are written against. The implementation
// replaces every body. The tests that use this stub are marked as expected to fail until then.

// The date the committed ranking is computed on.
export const REFERENCE_DATE = "2026-12-20"

// How many top prospects get a draft opener.
export const TOP_OPENERS = 15

export const WEIGHTS = {
  fit: {
    max: 40,
    fleetSizeMax: 15,
    vehicleTypeMax: 15,
    cvseMax: 10,
    lowConfidenceFleetCap: 8
  },
  signal: {
    max: 40,
    nearbyListedBonus: 2
  },
  proximity: {
    max: 20
  }
} as const

export interface ProspectInput {
  readonly prospect_id: string
  readonly name: string
  readonly area: string
  readonly sector: string
  readonly distance_km: number
  readonly fleet_size: { readonly min: number; readonly max: number; readonly confidence: string }
  readonly vehicle_types: ReadonlyArray<string>
  readonly cvse_likelihood: string
  readonly likely_existing_account: boolean
  readonly near_listed_competitor?: boolean
}

export interface ScoringSignal {
  readonly type: string
  readonly event_date: string
  readonly strength: number
  readonly base_strength: number
  readonly window_months: number
}

export interface SwitchSignal {
  readonly signal_id: string
  readonly type: string
  readonly subject: { readonly kind: string; readonly id: string }
  readonly event_date: string
  readonly observed_at: string
  readonly strength: number
  readonly claim_ids: ReadonlyArray<string>
}

export interface CatalogueEntry {
  readonly type: string
  readonly base_strength: number
  readonly window_months: number
}

export interface ProspectLink {
  readonly prospect_id: string
  readonly competitor_id: string
  readonly kind: string
}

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
  readonly opener: string | null
  readonly reasons: ReadonlyArray<string>
}

export interface RankInput {
  readonly prospects: ReadonlyArray<ProspectInput>
  readonly signals: ReadonlyArray<SwitchSignal>
  readonly catalogue: ReadonlyArray<CatalogueEntry>
  readonly links: ReadonlyArray<ProspectLink>
  readonly reference_date: string
}

const notImplemented = (name: string): never => {
  throw new Error(`ProspectScore.${name} is not implemented yet`)
}

export const score = (
  _prospect: ProspectInput,
  _signals: ReadonlyArray<ScoringSignal>,
  _referenceDate: string
): ScoreResult => notImplemented("score")

export const draftOpener = (_prospect: ProspectInput): string => notImplemented("draftOpener")

export const rankProspects = (_input: RankInput): ReadonlyArray<RankedProspect> => notImplemented("rankProspects")
