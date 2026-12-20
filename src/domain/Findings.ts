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
// A North American phone number in any usual spelling: (604)555-1234, 604-555-1234, 6045551234, +1 604 555 1234.
// Any match fails the build, except the shop's own public business number, which is public and may appear.
export const PHONE_NUMBER = /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g
// The shop's public business number as ten digits (content/brand-profile.md).
const SHOP_PUBLIC_DIGITS = "6049460354"
// Contact details are text. A URL is not one (its digits are an id, such as /listing/1234567890), and
// the locator keys hold URLs. Numbers are not text at all, so a coordinate or a distance is never read.
const URL_KEYS: ReadonlySet<string> = new Set(["canonical_locator", "raw_url"])
const URL_TEXT = /^https?:\/\//i
const contactText = (value: unknown, key = ""): ReadonlyArray<string> => {
  if (typeof value === "string") return URL_KEYS.has(key) || URL_TEXT.test(value.trim()) ? [] : [value]
  if (Array.isArray(value)) return value.flatMap((item) => contactText(item, key))
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([name, item]) => contactText(item, name))
  }
  return []
}
const holdsPersonalPhone = (topic: string, file: string, text: string): boolean =>
  parseFile(topic, file, text).flatMap((value) => contactText(value)).some((line) =>
    [...line.matchAll(PHONE_NUMBER)].some((match) => match[0].replace(/\D/g, "").slice(-10) !== SHOP_PUBLIC_DIGITS)
  )

// ---------------------------------------------------------------------------------------------------
// Scalar schemas
// ---------------------------------------------------------------------------------------------------

const Text = Schema.Trim.check(Schema.isNonEmpty())
// Ledger ids (sources, evidence, claims, runs) are opaque but URL-safe; topic records use lower-case kebab.
const LedgerId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]*$/))
const Kebab = Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
// A switch-signal type, such as competitor_closed. The catalogue names its types in snake_case, the
// way the owner listed them (CONTEXT.md, test/research/switch-signals.test.ts); ids stay kebab-case.
const SignalType = Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:_[a-z0-9]+)*$/))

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
  steps: Schema.Array(RunStep),
  // A caveat about the whole run, such as timings reconstructed afterwards. Steps carry their own.
  note: Schema.optionalKey(Text)
})
export type RunManifest = typeof RunManifest.Type

// ---------------------------------------------------------------------------------------------------
// Topic records. Each cites claims in its own topic's ledger.
// ---------------------------------------------------------------------------------------------------

export const Segment = Schema.Struct({
  segment_id: Kebab,
  name: Text,
  summary: Text,
  // Optional: public data cannot size every segment, and a placeholder number would be a false one.
  size: Schema.optionalKey(Schema.Struct({
    min: Count,
    max: Count,
    unit: Text,
    confidence: Confidence,
    claim_ids: Claims
  })),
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
  type: SignalType,
  definition: Text,
  // May be empty for a type the owner asked for that no free public source could detect; then the
  // notes must say why (checked in decodeTopic), so a gap is stated rather than hidden.
  sources: Schema.Array(LedgerId),
  base_strength: Unit,
  window_months: Positive,
  // How the type is detected, and its limits, in the researcher's words.
  notes: Schema.optionalKey(Text),
  availability: Schema.optionalKey(Schema.Literals(["detected", "partial", "not_available"]))
})
export type CatalogueEntry = typeof CatalogueEntry.Type

// Amendment 3: a prospect's switch-signal ranking. Fit, signal and proximity are whole points that sum to the total,
// which is 0 to 100 (checked in decodeTopic, because a sum is a rule across fields).
export const Ranking = Schema.Struct({
  prospect_id: Kebab,
  total: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 })),
  fit: Count,
  signal: Count,
  proximity: Count,
  // The reason to call now and a draft opener for the owner, in words. Drafts are never sent.
  why_now: Text,
  opener: Text,
  reasons: Schema.Array(Text)
})
export type Ranking = typeof Ranking.Type

export const Signal = Schema.Struct({
  signal_id: Kebab,
  type: SignalType,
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
  "links.json",
  "ranking.json"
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
  readonly rankings: ReadonlyArray<Ranking>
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
  links: [],
  rankings: []
}

// ---------------------------------------------------------------------------------------------------
// Decoding
// ---------------------------------------------------------------------------------------------------

// Decoding is strict: a key the schema does not name is an error, not dropped.
const STRICT = { onExcessProperty: "error" } as const

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

// Every refusal names the topic and the file it came from, so a broken record is easy to find.
const refuse = (topic: string, file: string, problem: string): never => {
  throw new Error(`${topic}/${file}: ${problem}`)
}

const decodeAt = <S extends Schema.Decoder<unknown>>(schema: S, value: unknown, topic: string, file: string): S["Type"] => {
  try {
    return Schema.decodeUnknownSync(schema)(value, STRICT)
  } catch (error) {
    return refuse(topic, file, errorText(error))
  }
}

// One JSON document, or, for a .jsonl file, one value per non-blank line.
const parseFile = (topic: string, file: string, text: string): ReadonlyArray<unknown> => {
  const parse = (source: string, where: string): unknown => {
    try {
      return JSON.parse(source)
    } catch {
      return refuse(topic, file, `is not valid JSON${where}`)
    }
  }
  if (!file.endsWith(".jsonl")) return [parse(text, "")]
  return text.split("\n").flatMap((line, index) => (line.trim() === "" ? [] : [parse(line, ` on line ${index + 1}`)]))
}

// A reference from one record to another must name a record of the same topic.
const citesKnown = (
  topic: string,
  file: string,
  owner: string,
  kind: string,
  ids: ReadonlyArray<string>,
  known: ReadonlySet<string>
): void => {
  for (const id of ids) {
    if (!known.has(id)) refuse(topic, file, `${owner} cites ${kind} "${id}", which is not in this topic`)
  }
}

const idsOf = <T>(records: ReadonlyArray<T>, id: (record: T) => string): Set<string> => new Set(records.map(id))

// One topic's records after their own files decode, with the checks that need only that topic.
interface TopicData {
  readonly topic: string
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
  readonly rankings: ReadonlyArray<Ranking>
}

const decodeTopic = (input: TopicInput): TopicData => {
  const { topic, files } = input
  for (const file of Object.keys(files)) {
    const known = LEDGER_FILES.includes(file) || file === MANIFEST_FILE || RECORD_FILES.includes(file)
    if (!known) refuse(topic, file, "is not a file the data contract names")
  }
  for (const [file, text] of Object.entries(files)) {
    if (EMAIL_ADDRESS.test(text)) refuse(topic, file, "holds an email address; only business addresses may appear")
    if (holdsPersonalPhone(topic, file, text)) refuse(topic, file, "holds a phone number; only the shop's public number may appear")
  }

  // A file that is absent is an empty list: a topic may hold only some of its records yet.
  const decodeFile = <S extends Schema.Decoder<unknown>>(file: string, schema: S): ReadonlyArray<S["Type"]> => {
    const text = files[file]
    if (text === undefined) return []
    return parseFile(topic, file, text).map((value) => decodeAt(schema, value, topic, file))
  }
  const decodeList = <S extends Schema.Decoder<unknown>>(file: string, schema: S): ReadonlyArray<S["Type"]> =>
    decodeFile(file, Schema.Array(schema)).flat()

  const sources = decodeFile("sources.jsonl", Source)
  const evidence = decodeFile("evidence.jsonl", Evidence)
  const claims = decodeFile("claims.jsonl", Claim)
  const manifests = decodeFile(MANIFEST_FILE, RunManifest)
  const segments = decodeList("segments.json", Segment)
  const channelPlays = decodeList("channel_plays.json", ChannelPlay)
  const competitors = decodeList("competitors.json", Competitor)
  const prospects = decodeList("prospects.json", Prospect)
  const catalogue = decodeList("catalogue.json", CatalogueEntry)
  const signals = decodeList("signals.json", Signal)
  const links = decodeList("links.json", Link)
  const rankings = decodeList("ranking.json", Ranking)
  if (rankings.length > 0 && topic !== "switch-signals") {
    refuse(topic, "ranking.json", "is named by the data contract only under switch-signals")
  }

  const sourceIds = idsOf(sources, (item) => item.source_id)
  const evidenceIds = idsOf(evidence, (item) => item.evidence_id)
  const claimIds = idsOf(claims, (item) => item.claim_id)
  const segmentIds = idsOf(segments, (item) => item.segment_id)
  const catalogueTypes = idsOf(catalogue, (item) => item.type)

  for (const item of evidence) {
    citesKnown(topic, "evidence.jsonl", `evidence ${item.evidence_id}`, "source", [item.source_id], sourceIds)
  }
  for (const claim of claims) {
    const owner = `claim ${claim.claim_id}`
    citesKnown(topic, "claims.jsonl", owner, "source", claim.cited_source_ids, sourceIds)
    citesKnown(topic, "claims.jsonl", owner, "evidence", claim.evidence_ids, evidenceIds)
  }
  for (const manifest of manifests) {
    if (manifest.topic !== topic) refuse(topic, MANIFEST_FILE, `topic is "${manifest.topic}", not "${topic}"`)
    for (const step of manifest.steps) {
      if (step.source_id !== undefined) {
        citesKnown(topic, MANIFEST_FILE, `step ${step.step_id}`, "source", [step.source_id], sourceIds)
      }
    }
  }
  for (const segment of segments) {
    const owner = `segment ${segment.segment_id}`
    if (segment.size !== undefined) {
      if (segment.size.min > segment.size.max) refuse(topic, "segments.json", `${owner} has size.min above size.max`)
      citesKnown(topic, "segments.json", owner, "claim", segment.size.claim_ids, claimIds)
    }
    for (const driver of segment.drivers) {
      citesKnown(topic, "segments.json", owner, "claim", driver.claim_ids, claimIds)
    }
  }
  for (const play of channelPlays) {
    const owner = `channel play ${play.play_id}`
    citesKnown(topic, "channel_plays.json", owner, "segment", [play.segment_id], segmentIds)
    citesKnown(topic, "channel_plays.json", owner, "claim", play.claim_ids, claimIds)
    if (play.cost_range !== undefined && play.cost_range.min > play.cost_range.max) {
      refuse(topic, "channel_plays.json", `${owner} has cost_range.min above cost_range.max`)
    }
  }
  for (const competitor of competitors) {
    const owner = `competitor ${competitor.competitor_id}`
    citesKnown(topic, "competitors.json", owner, "claim", competitor.claim_ids, claimIds)
  }
  for (const prospect of prospects) {
    const owner = `prospect ${prospect.prospect_id}`
    if (prospect.fleet_size.min > prospect.fleet_size.max) {
      refuse(topic, "prospects.json", `${owner} has fleet_size.min above fleet_size.max`)
    }
    citesKnown(topic, "prospects.json", owner, "claim", prospect.claim_ids, claimIds)
  }
  for (const entry of catalogue) {
    if (entry.sources.length === 0 && entry.notes === undefined) {
      refuse(topic, "catalogue.json", `signal type ${entry.type} has no sources and no notes saying why`)
    }
    citesKnown(topic, "catalogue.json", `signal type ${entry.type}`, "source", entry.sources, sourceIds)
  }
  for (const signal of signals) {
    const owner = `signal ${signal.signal_id}`
    citesKnown(topic, "signals.json", owner, "signal type", [signal.type], catalogueTypes)
    citesKnown(topic, "signals.json", owner, "claim", signal.claim_ids, claimIds)
  }
  for (const link of links) {
    const owner = `link ${link.prospect_id} to ${link.competitor_id}`
    citesKnown(topic, "links.json", owner, "claim", link.claim_ids, claimIds)
  }
  for (const entry of rankings) {
    const parts = entry.fit + entry.signal + entry.proximity
    if (parts !== entry.total) {
      refuse(topic, "ranking.json", `prospect ${entry.prospect_id} has parts that do not sum to the total ${entry.total}`)
    }
  }

  return {
    topic,
    sources,
    evidence,
    claims,
    manifests,
    segments,
    channelPlays,
    competitors,
    prospects,
    catalogue,
    signals,
    links,
    rankings
  }
}

// Groups `research/<topic>/<file>` paths (with or without a leading slash) by topic, keeping only the
// contract topics. A path of any other shape, or in any other folder, is not part of the site.
// A folder name with its case, underscores and spaces folded to hyphens: "Why_Tilbury" becomes "why-tilbury".
const foldName = (name: string): string => name.trim().toLowerCase().replace(/[\s_]+/g, "-")

// Hidden files (the Finder's .DS_Store, say) are not research and are left out.
export const topicInputs = (files: Readonly<Record<string, string>>): ReadonlyArray<TopicInput> => {
  const byTopic = new Map<string, Record<string, string>>()
  const elsewhere = new Map<string, string[]>()
  for (const [path, text] of Object.entries(files)) {
    const parts = path.split("/").filter((part) => part !== "")
    if (parts[0] !== "research") continue
    if (parts.length > 3) throw new Error(`${path} is nested under a topic folder; nested files are not part of the data contract`)
    if (parts.length < 3) throw new Error(`${path} sits directly under research/; only topic folders may`)
    const topic = parts[1] ?? ""
    const file = parts[2] ?? ""
    if (file.startsWith(".")) continue
    if (!ContractTopics.includes(topic)) {
      elsewhere.set(topic, [...(elsewhere.get(topic) ?? []), file])
      continue
    }
    byTopic.set(topic, { ...byTopic.get(topic), [file]: text })
  }
  // A folder that is not a contract topic is an earlier run's, and is left out, unless its name is a near
  // miss of a contract topic (a case, separator or numbered copy). Such a folder is refused when it holds a
  // contract file name, because its records would otherwise vanish without a word.
  const contractFiles: ReadonlyArray<string> = [...LEDGER_FILES, MANIFEST_FILE, ...RECORD_FILES]
  for (const [topic, names] of elsewhere) {
    const folded = foldName(topic)
    const near = ContractTopics.find((name) => folded.startsWith(name))
    if (near === undefined) continue
    if (folded === near) throw new Error(`research/${topic} is not the contract topic; rename the folder to research/${near}`)
    const held = names.find((name) => contractFiles.includes(name))
    if (held !== undefined) {
      throw new Error(`research/${topic} is a near miss of research/${near} and holds ${held}; rename the folder to research/${near}`)
    }
  }
  return [...byTopic].map(([topic, topicFiles]) => ({ topic, files: topicFiles }))
}

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

// Decodes every topic, then checks what only the whole dataset can see: an id is unique within its kind,
// and a record that cites another topic's record names one that exists. Topics are read in name order,
// so the result does not depend on the order the caller gives them.
export const decodeFindings = (inputs: ReadonlyArray<TopicInput>): Findings => {
  const names = inputs.map((input) => input.topic)
  const repeated = names.find((name, index) => names.indexOf(name) !== index)
  if (repeated !== undefined) throw new Error(`research: the topic "${repeated}" is given twice`)
  const topics = [...inputs].sort((a, b) => compareText(a.topic, b.topic)).map(decodeTopic)

  // A topic may re-cite another topic's ledger records so that it stands on its own. A record that two
  // topics carry identically is kept once; two different records with one id still fail below.
  const shared = <A>(items: ReadonlyArray<A>, idOf: (item: A) => string): ReadonlyArray<A> => {
    const kept = new Map<string, string>()
    return items.filter((item) => {
      const id = idOf(item)
      const text = JSON.stringify(item)
      if (kept.get(id) === text) return false
      if (!kept.has(id)) kept.set(id, text)
      return true
    })
  }
  const sources = shared(topics.flatMap((topic) => topic.sources), (item) => item.source_id)
  const evidence = shared(topics.flatMap((topic) => topic.evidence), (item) => item.evidence_id)
  const claims = shared(topics.flatMap((topic) => topic.claims), (item) => item.claim_id)
  const manifests = topics.flatMap((topic) => topic.manifests)
  const segments = topics.flatMap((topic) => topic.segments)
  const channelPlays = topics.flatMap((topic) => topic.channelPlays)
  const competitors = topics.flatMap((topic) => topic.competitors)
  const prospects = topics.flatMap((topic) => topic.prospects)
  const catalogue = topics.flatMap((topic) => topic.catalogue)
  const signals = topics.flatMap((topic) => topic.signals)
  const links = topics.flatMap((topic) => topic.links)
  const rankings = topics.flatMap((topic) => topic.rankings)

  const unique = (kind: string, ids: ReadonlyArray<string>): void => {
    const seen = new Set<string>()
    for (const id of ids) {
      if (seen.has(id)) throw new Error(`research: the ${kind} id "${id}" is used by more than one record`)
      seen.add(id)
    }
  }
  unique("source", sources.map((item) => item.source_id))
  unique("evidence", evidence.map((item) => item.evidence_id))
  unique("claim", claims.map((item) => item.claim_id))
  unique("run", manifests.map((item) => item.run_id))
  unique("segment", segments.map((item) => item.segment_id))
  unique("channel play", channelPlays.map((item) => item.play_id))
  unique("competitor", competitors.map((item) => item.competitor_id))
  unique("prospect", prospects.map((item) => item.prospect_id))
  unique("signal", signals.map((item) => item.signal_id))
  unique("signal type", catalogue.map((item) => item.type))
  unique("ranking", rankings.map((item) => item.prospect_id))

  const competitorIds = idsOf(competitors, (item) => item.competitor_id)
  const prospectIds = idsOf(prospects, (item) => item.prospect_id)
  for (const prospect of prospects) {
    if (prospect.current_provider !== undefined && !competitorIds.has(prospect.current_provider)) {
      throw new Error(
        `research: prospect ${prospect.prospect_id} names the current provider "${prospect.current_provider}", which is not a fleet competitor`
      )
    }
  }
  for (const signal of signals) {
    const known = signal.subject.kind === "prospect" ? prospectIds : competitorIds
    if (!known.has(signal.subject.id)) {
      throw new Error(
        `research: signal ${signal.signal_id} is about the ${signal.subject.kind} "${signal.subject.id}", which does not exist`
      )
    }
  }
  for (const link of links) {
    if (!prospectIds.has(link.prospect_id) || !competitorIds.has(link.competitor_id)) {
      throw new Error(`research: link ${link.prospect_id} to ${link.competitor_id} names a record that does not exist`)
    }
  }
  const universeIds = new Set(
    topics.filter((topic) => topic.topic === "fleet-universe").flatMap((topic) => topic.prospects).map((prospect) => prospect.prospect_id)
  )
  for (const entry of rankings) {
    if (!universeIds.has(entry.prospect_id)) {
      throw new Error(`research: the ranking names the prospect "${entry.prospect_id}", which is not in fleet-universe`)
    }
  }

  return {
    topics: topics.map((topic) => topic.topic),
    sources,
    evidence,
    claims,
    manifests,
    segments,
    channelPlays,
    competitors,
    prospects,
    catalogue,
    signals,
    links,
    rankings
  }
}

// ---------------------------------------------------------------------------------------------------
// The overview on /findings
// ---------------------------------------------------------------------------------------------------

// The headline on /findings: counts and one answer per question. A question with no data is
// "researching"; otherwise its text is drawn from the data. Pure: it depends on the records, not their order.
export const Headline = Schema.Struct({
  state: Schema.Literals(["researching", "ready"]),
  text: Schema.String
})
export type Headline = typeof Headline.Type

// A source as a link: its title and the URL it opens.
export const SourceLink = Schema.Struct({ title: Schema.String, url: Schema.String })
export type SourceLink = typeof SourceLink.Type

export const Overview = Schema.Struct({
  // Null when the topic that the figure counts has no records: a figure with no data is not a zero finding.
  prospects: Schema.NullOr(Count),
  existingAccounts: Count,
  segments: Schema.NullOr(Count),
  plays: Schema.NullOr(Count),
  targets: Headline,
  // The rule the target follows, and the tie it may name. Always present, so the rule is shown before any target is.
  targetRule: Schema.String,
  // The sources the target's size cites, and whether a sized target has none registered.
  targetSources: Schema.Array(SourceLink),
  targetUnsourced: Schema.Boolean,
  calls: Headline
})
export type Overview = typeof Overview.Type

const researching: Headline = { state: "researching", text: "" }
const counted = (count: number, one: string, many: string): string => (count === 1 ? `1 ${one}` : `${count} ${many}`)

// The plays that back a target: the shop can start them free, and public evidence backs them at least moderately.
// A paid play is not a free start, and weak evidence does not back a target.
const backedFreePlays = (findings: Findings, segmentId: string): number =>
  findings.channelPlays.filter((play) =>
    play.segment_id === segmentId &&
    play.cost_tier === "free" &&
    (play.evidence_strength === "strong" || play.evidence_strength === "moderate")
  ).length

// The lead segments: those with the most backed free plays, in segments.json order. More than one is a tie. No
// segment with zero backed plays leads, so a target is never named without a play behind it. The first lead is the
// target the overview names; the rest are named as tied.
export const leadSegment = (findings: Findings): ReadonlyArray<Segment> => {
  const counted = findings.segments.map((segment) => ({ segment, count: backedFreePlays(findings, segment.segment_id) }))
  const most = Math.max(0, ...counted.map((item) => item.count))
  return most === 0 ? [] : counted.filter((item) => item.count === most).map((item) => item.segment)
}

// The rule the target follows, in words, and the tie it may name. The owner is to confirm the rule.
export const TargetRule =
  "The target is the segment with the most free channel plays backed by moderate or strong evidence (rule to be confirmed by the owner)."
const namesOf = (names: ReadonlyArray<string>): string =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1] ?? ""}`
export const targetRuleOf = (findings: Findings): string => {
  const leads = leadSegment(findings)
  const first = leads[0]
  if (first === undefined || leads.length < 2) return TargetRule
  const count = backedFreePlays(findings, first.segment_id)
  return `${TargetRule} ${namesOf(leads.map((segment) => segment.name))} tie on ${count} such plays each; the research lists ${first.name} first.`
}

// A count as text with thousands separators: 105976 reads 105,976.
export const countText = (count: number): string => String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ",")

// The head of a size's unit, before its source note or a derived figure: "people in North Delta (2021 Census); about
// 37,800 households" reads "people in North Delta". A unit with no such note is read whole.
const unitHead = (unit: string): string => {
  const head = (unit.split(/\s*[(;]/)[0] ?? "").trim()
  return head === "" ? unit : head
}

// A segment's size as the views show it. A size whose min equals its max is one number ("about 105,976 people");
// a range is two. A segment with no public size reads "not sized", never a number.
export const segmentSize = (segment: Segment): string => {
  const size = segment.size
  if (size === undefined) return "not sized"
  const unit = unitHead(size.unit)
  return size.min === size.max
    ? `about ${countText(size.min)} ${unit}`
    : `${countText(size.min)} to ${countText(size.max)} ${unit}`
}

// The sources a set of claims cites, each once, in the order the claims list them.
export const sourceLinksOf = (findings: Findings, claimIds: ReadonlyArray<string>): ReadonlyArray<SourceLink> => {
  const seen = new Set<string>()
  const links: Array<SourceLink> = []
  for (const claimId of claimIds) {
    for (const claim of findings.claims.filter((item) => item.claim_id === claimId)) {
      for (const sourceId of claim.cited_source_ids) {
        const source = findings.sources.find((item) => item.source_id === sourceId)
        if (source === undefined || seen.has(sourceId)) continue
        seen.add(sourceId)
        links.push({ title: source.title, url: source.canonical_locator })
      }
    }
  }
  return links
}

// A size's note as the target line words it: its confidence, then the notes in its unit's parentheses, such as
// "low confidence; c. 2021, Delta Chamber count". The unit's head is not repeated here; segmentSize gives it.
export const sizeNoteOf = (size: NonNullable<Segment["size"]>): string => {
  const notes = [...size.unit.matchAll(/\(([^)]*)\)/g)].map((match) => match[1] ?? "")
  return [`${size.confidence} confidence`, ...notes].join("; ")
}

export const overviewOf = (findings: Findings): Overview => {
  // A prospect marked as a likely existing account is left out of the count of prospects.
  const open = findings.prospects.filter((prospect) => !prospect.likely_existing_account).length
  const existingAccounts = findings.prospects.length - open
  const lead = leadSegment(findings)[0]
  const targetSources = lead?.size === undefined ? [] : sourceLinksOf(findings, lead.size.claim_ids)
  // A target is named only when a channel play supports the segment; a segment with no play is not a target yet.
  return {
    targetRule: targetRuleOf(findings),
    targetSources,
    targetUnsourced: lead?.size !== undefined && targetSources.length === 0,
    prospects: findings.prospects.length === 0 ? null : open,
    existingAccounts,
    segments: findings.segments.length === 0 ? null : findings.segments.length,
    plays: findings.channelPlays.length === 0 ? null : findings.channelPlays.length,
    targets: lead !== undefined
      ? {
        state: "ready",
        text: `${lead.name} (${segmentSize(lead)}${lead.size === undefined ? "" : `; ${sizeNoteOf(lead.size)}`}): ${lead.summary}`
      }
      : researching,
    // Every prospect a likely existing account is an answer too: there is no open call, and the text says so.
    calls: open === 0 && existingAccounts === 0
      ? researching
      : open === 0
        ? {
          state: "ready",
          text: `Every prospect in the fleet universe is a likely existing account: ${counted(existingAccounts, "prospect", "prospects")}, so there is no open call to make.`
        }
        : {
          state: "ready",
          text: `${counted(open, "prospect", "prospects")} in the fleet universe ${open === 1 ? "is" : "are"} not a likely existing account.` +
            (existingAccounts === 0
              ? ""
              : ` ${counted(existingAccounts, "likely existing account", "likely existing accounts")} ${existingAccounts === 1 ? "is" : "are"} left out of this count.`)
        }
  }
}
