import { Schema } from "effect"

// The research the findings pages show, decoded from the data contract in issue #26's comment. Each
// topic is a folder research/<topic>/ holding a self-contained ledger (sources, evidence, claims) and the
// topic's records. Decoding is pure: the caller passes the file texts, so the build, the server and the
// tests all read the same rules. Every record is closed: a field the contract does not name fails.

// The topics the site reads. Any other folder under research/ is not part of the site, so an earlier
// run that does not follow the contract (research/industry-operations) is left out.
export const ContractTopics: ReadonlyArray<string> = ["why-tilbury", "fleet-competitors", "fleet-universe", "switch-signals"]

// Areas named by the contract. Anything else fails the build, so a new area is a contract change.
export const Areas = [
  "Tilbury",
  "Annacis Island",
  "Deltaport",
  "Boundary Bay",
  "North Delta",
  "Ladner",
  "Tsawwassen",
  "East Richmond",
  "Richmond",
  "Surrey",
  "New Westminster",
  "Other"
] as const

// A business address or an email is public only as a business address: an email address anywhere in a
// data file fails the build (see decodeFindings).
export const EMAIL_ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/

// ---------------------------------------------------------------------------------------------------
// Scalar schemas
// ---------------------------------------------------------------------------------------------------

const Text = Schema.Trim.check(Schema.isNonEmpty())
// Ledger ids (sources, evidence, claims, runs) are opaque but URL-safe; topic records use lower-case kebab.
const LedgerId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]*$/))
const Kebab = Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))

const isCalendarDate = (text: string): boolean => {
  const [year = 0, month = 0, day = 0] = text.split("-").map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth
}
// YYYY-MM-DD, a real day.
const Day = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
  Schema.makeFilter((text: string) => isCalendarDate(text))
)
// An ISO 8601 instant, as the run manifests write it.
const Instant = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/))
const Url = Schema.String.check(Schema.isPattern(/^https?:\/\/\S+$/))
const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const Positive = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
const Unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))
const Money = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
const Distance = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
const Claims = Schema.Array(LedgerId).check(Schema.isMinLength(1))
const Confidence = Schema.Literals(["high", "medium", "low"])
const Strength = Schema.Literals(["strong", "moderate", "weak"])
const Area = Schema.Literals(Areas)

const Location = Schema.Struct({
  lat: Schema.Finite.check(Schema.isBetween({ minimum: -90, maximum: 90 })),
  lon: Schema.Finite.check(Schema.isBetween({ minimum: -180, maximum: 180 }))
})

const Range = Schema.Struct({ min: Count, max: Count, confidence: Confidence })

// ---------------------------------------------------------------------------------------------------
// Ledger records
// ---------------------------------------------------------------------------------------------------

export const Source = Schema.Struct({
  source_id: LedgerId,
  canonical_locator: Url,
  title: Text,
  source_type: Schema.Literals(["web", "dataset", "pdf", "listing"]),
  publisher: Schema.optionalKey(Text),
  accessed_at: Day
})
export type Source = typeof Source.Type

export const Evidence = Schema.Struct({
  evidence_id: LedgerId,
  source_id: LedgerId,
  quote: Text,
  locator: Text,
  captured_at: Day
})
export type Evidence = typeof Evidence.Type

export const Claim = Schema.Struct({
  claim_id: LedgerId,
  text: Text,
  cited_source_ids: Claims,
  evidence_ids: Schema.Array(LedgerId),
  support_status: Schema.Literals(["supported", "partial", "unsupported"]),
  evidence_strength: Strength
})
export type Claim = typeof Claim.Type

export const RunStep = Schema.Struct({
  step_id: LedgerId,
  label: Text,
  kind: Schema.Literals(["search", "fetch", "parse", "derive"]),
  source_id: Schema.optionalKey(LedgerId),
  started_at: Instant,
  finished_at: Instant,
  outcome: Schema.Literals(["success", "retry", "failure"]),
  attempts: Positive,
  note: Schema.optionalKey(Text)
})
export type RunStep = typeof RunStep.Type

export const RunManifest = Schema.Struct({
  run_id: LedgerId,
  topic: Kebab,
  started_at: Instant,
  finished_at: Instant,
  steps: Schema.Array(RunStep)
})
export type RunManifest = typeof RunManifest.Type

// ---------------------------------------------------------------------------------------------------
// Topic records. Each cites claims in its own topic's ledger.
// ---------------------------------------------------------------------------------------------------

export const Segment = Schema.Struct({
  segment_id: Kebab,
  name: Text,
  summary: Text,
  size: Schema.Struct({
    min: Count,
    max: Count,
    unit: Text,
    confidence: Confidence,
    claim_ids: Claims
  }),
  drivers: Schema.Array(Schema.Struct({ text: Text, claim_ids: Claims }))
})
export type Segment = typeof Segment.Type

export const ChannelPlay = Schema.Struct({
  play_id: Kebab,
  segment_id: Kebab,
  channel: Text,
  play: Text,
  cost_tier: Schema.Literals(["free", "paid"]),
  cost_range: Schema.optionalKey(Schema.Struct({
    min: Money,
    max: Money,
    currency: Schema.Literal("CAD"),
    period: Schema.Literals(["month", "one-off", "year"])
  })),
  evidence_strength: Strength,
  claim_ids: Claims,
  kickstart_issue: Schema.optionalKey(Positive)
})
export type ChannelPlay = typeof ChannelPlay.Type

export const Competitor = Schema.Struct({
  competitor_id: Kebab,
  name: Text,
  area: Area,
  address: Text,
  location: Location,
  services: Schema.Array(Text),
  cvse_facility: Schema.Literals(["yes", "no", "unknown"]),
  review_summary: Schema.optionalKey(Text),
  status: Schema.Literals(["open", "closed", "sold", "changed"]),
  status_date: Schema.optionalKey(Day),
  claim_ids: Claims
})
export type Competitor = typeof Competitor.Type

export const Prospect = Schema.Struct({
  prospect_id: Kebab,
  name: Text,
  area: Area,
  sector: Text,
  address: Text,
  location: Location,
  distance_km: Distance,
  fleet_size: Range,
  vehicle_types: Schema.Array(Text),
  cvse_likelihood: Confidence,
  current_provider: Schema.optionalKey(Kebab),
  likely_existing_account: Schema.Boolean,
  claim_ids: Claims
})
export type Prospect = typeof Prospect.Type

export const CatalogueEntry = Schema.Struct({
  type: Kebab,
  definition: Text,
  sources: Claims,
  base_strength: Unit,
  window_months: Positive
})
export type CatalogueEntry = typeof CatalogueEntry.Type

export const Signal = Schema.Struct({
  signal_id: Kebab,
  type: Kebab,
  subject: Schema.Struct({ kind: Schema.Literals(["prospect", "competitor"]), id: Kebab }),
  event_date: Day,
  observed_at: Day,
  strength: Unit,
  claim_ids: Claims
})
export type Signal = typeof Signal.Type

export const Link = Schema.Struct({
  prospect_id: Kebab,
  competitor_id: Kebab,
  kind: Schema.Literals(["probable_customer", "nearby_fleet"]),
  basis: Text,
  confidence: Confidence,
  claim_ids: Claims
})
export type Link = typeof Link.Type

// The file each record type is read from, by file name. A file outside this list fails the build: a
// misspelt name would otherwise leave a topic silently empty.
export const LEDGER_FILES: ReadonlyArray<string> = ["sources.jsonl", "evidence.jsonl", "claims.jsonl"]
export const MANIFEST_FILE = "run_manifest.json"
export const RECORD_FILES: ReadonlyArray<string> = [
  "segments.json",
  "channel_plays.json",
  "competitors.json",
  "prospects.json",
  "catalogue.json",
  "signals.json",
  "links.json"
]

// One topic's files, by file name, with their texts.
export interface TopicInput {
  readonly topic: string
  readonly files: Readonly<Record<string, string>>
}

// Every decoded record of every topic. Ids are unique within their kind across the dataset, because
// records cite each other by id across topics (a prospect's current provider is a fleet competitor).
export interface Findings {
  readonly topics: ReadonlyArray<string>
  readonly sources: ReadonlyArray<Source>
  readonly evidence: ReadonlyArray<Evidence>
  readonly claims: ReadonlyArray<Claim>
  readonly manifests: ReadonlyArray<RunManifest>
  readonly segments: ReadonlyArray<Segment>
  readonly channelPlays: ReadonlyArray<ChannelPlay>
  readonly competitors: ReadonlyArray<Competitor>
  readonly prospects: ReadonlyArray<Prospect>
  readonly catalogue: ReadonlyArray<CatalogueEntry>
  readonly signals: ReadonlyArray<Signal>
  readonly links: ReadonlyArray<Link>
}

export const emptyFindings: Findings = {
  topics: [],
  sources: [],
  evidence: [],
  claims: [],
  manifests: [],
  segments: [],
  channelPlays: [],
  competitors: [],
  prospects: [],
  catalogue: [],
  signals: [],
  links: []
}

// ---------------------------------------------------------------------------------------------------
// Functions. Stubs until the decoder lands (issue #26, step 2).
// ---------------------------------------------------------------------------------------------------

// Groups `research/<topic>/<file>` paths (with or without a leading slash) by topic, keeping only the
// contract topics.
export const topicInputs = (_files: Readonly<Record<string, string>>): ReadonlyArray<TopicInput> => {
  throw new Error("not implemented")
}

// Decodes every topic and checks the references between records. Throws an Error naming the topic,
// the file and the record when anything does not follow the contract.
export const decodeFindings = (_inputs: ReadonlyArray<TopicInput>): Findings => {
  throw new Error("not implemented")
}

// The headline on /findings: counts and one answer per question. Pure, and the same for any order of
// the records.
export const Headline = Schema.Struct({
  state: Schema.Literals(["researching", "ready"]),
  text: Schema.String
})
export type Headline = typeof Headline.Type

export const Overview = Schema.Struct({
  prospects: Count,
  existingAccounts: Count,
  segments: Count,
  plays: Count,
  targets: Headline,
  calls: Headline
})
export type Overview = typeof Overview.Type

export const overviewOf = (_findings: Findings): Overview => {
  throw new Error("not implemented")
}
