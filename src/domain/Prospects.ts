import { Effect, Schema } from "effect"
import { Areas, Prospect, Signal, Source, type Findings } from "#domain/Findings"

// The fleet prospects view: the ranked table, its filters and sort, and the drawer. The board is built
// from the decoded Findings and the scores, and the table is a function of the board and the URL's search.
// Pure: the page passes its data in, so the tests and the site rank the same records the same way.
//
// A prospect's score (CONTEXT.md) is 0 to 100 and is made of three parts: fit, switch signals with their
// recency, and proximity. Each part is shown, and the score bar is their split. The total is the scorer's
// (#37) and is shown as it is written. Until the scorer writes scores, `scores` is empty and each row reads
// "score pending".

// ---------------------------------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------------------------------

const Score = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 }))

export const ScoreBreakdown = Schema.Struct({
  total: Score,
  fit: Score,
  signal: Score,
  proximity: Score
})
export type ScoreBreakdown = typeof ScoreBreakdown.Type

// ---------------------------------------------------------------------------------------------------
// The URL's search: the filters and the sort. A filter the URL leaves out is "any"; the sort is "score".
// ---------------------------------------------------------------------------------------------------

export const ProspectSort = Schema.Literals(["score", "distance", "fleet"])
export type ProspectSort = typeof ProspectSort.Type

export const ProspectSearchFields = {
  area: Schema.optional(Schema.Literals(Areas)),
  sector: Schema.optional(Schema.String),
  // The least fleet size a prospect may have: its low estimate is at least this many vehicles.
  fleet: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  // A switch signal type: the prospect needs a signal of this type that is inside its window.
  signal: Schema.optional(Schema.String),
  minScore: Schema.optional(Score),
  sort: ProspectSort.pipe(Schema.withDecodingDefaultKey(Effect.succeed("score" as const)))
}
export const ProspectSearch = Schema.Struct(ProspectSearchFields)
export type ProspectSearch = typeof ProspectSearch.Type

// ---------------------------------------------------------------------------------------------------
// The board: one row per prospect the ranking lists, with what its drawer shows.
// ---------------------------------------------------------------------------------------------------

// A switch signal on a prospect's timeline. `inWindow` is whether it still counts (CONTEXT.md: each type
// counts only within its window), and `sources` are the sources of its claims.
export const SignalEntry = Schema.Struct({
  signal: Signal,
  label: Schema.String,
  inWindow: Schema.Boolean,
  sources: Schema.Array(Source)
})
export type SignalEntry = typeof SignalEntry.Type

// A fleet competitor a prospect is tied to. A probable customer has a public mention; a nearby fleet does not.
export const ProspectLink = Schema.Struct({
  kind: Schema.Literals(["probable_customer", "nearby_fleet"]),
  competitor: Schema.String,
  basis: Schema.String
})
export type ProspectLink = typeof ProspectLink.Type

export const ProspectRow = Schema.Struct({
  prospect: Prospect,
  // The name of the fleet competitor that services the prospect today, when the data names one.
  provider: Schema.optionalKey(Schema.String),
  links: Schema.Array(ProspectLink),
  score: Schema.optionalKey(ScoreBreakdown),
  // Newest first.
  timeline: Schema.Array(SignalEntry),
  // The strongest signal inside its window, the newest on a tie.
  topSignal: Schema.optionalKey(SignalEntry),
  sources: Schema.Array(Source),
  // Set by the later "why now" and draft opener work (#36); absent until then.
  whyNow: Schema.optionalKey(Schema.String),
  opener: Schema.optionalKey(Schema.String)
})
export type ProspectRow = typeof ProspectRow.Type

export const SignalType = Schema.Struct({ type: Schema.String, label: Schema.String })

export const ProspectBoard = Schema.Struct({
  rows: Schema.Array(ProspectRow),
  // The areas and sectors the rows hold, for the filter options. Areas keep the contract's order.
  areas: Schema.Array(Schema.Literals(Areas)),
  sectors: Schema.Array(Schema.String),
  signalTypes: Schema.Array(SignalType),
  // Prospects flagged as likely existing accounts, left out of the rows. Each has a page that says so.
  unranked: Schema.Array(Prospect),
  // The count of those, which the public page does not show.
  excluded: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  // The latest observation date among the signals: the date the signal windows are counted from.
  asOf: Schema.optionalKey(Schema.String),
  // True once any row has a score.
  scored: Schema.Boolean
})
export type ProspectBoard = typeof ProspectBoard.Type

// Scores and the "why now" lines and draft openers, keyed by prospect id. Both are empty in production
// until their tickets write them.
export interface ProspectInputs {
  readonly scores?: Readonly<Record<string, ScoreBreakdown>>
  readonly briefs?: Readonly<Record<string, { readonly whyNow?: string; readonly opener?: string }>>
  // Signal types the catalogue marks not_available: a signal of one of them is not a switch signal.
  readonly unavailable?: ReadonlySet<string>
}

// ---------------------------------------------------------------------------------------------------
// Building the board
// ---------------------------------------------------------------------------------------------------

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

const byId = <T>(items: ReadonlyArray<T>, id: (item: T) => string): ReadonlyMap<string, T> =>
  new Map(items.map((item) => [id(item), item]))

// Whole months from one YYYY-MM-DD day to a later one: a day short of the month does not count.
const monthsBetween = (from: string, to: string): number => {
  const [fromYear = 0, fromMonth = 0, fromDay = 0] = from.split("-").map(Number)
  const [toYear = 0, toMonth = 0, toDay = 0] = to.split("-").map(Number)
  const months = (toYear - fromYear) * 12 + (toMonth - fromMonth)
  return toDay < fromDay ? months - 1 : months
}

// A signal counts while its event is no later than the as-of day and within its type's window.
const inWindowOn = (signal: Signal, window: number | undefined, asOf: string | undefined): boolean =>
  asOf !== undefined &&
  window !== undefined &&
  signal.event_date <= asOf &&
  monthsBetween(signal.event_date, asOf) <= window

const latest = (days: ReadonlyArray<string>): string | undefined =>
  days.reduce<string | undefined>((best, day) => (best === undefined || day > best ? day : best), undefined)

// The stronger signal first, then the newer, then the id, so the top signal does not depend on the order
// the data lists the records in.
const strongestFirst = (a: SignalEntry, b: SignalEntry): number =>
  b.signal.strength - a.signal.strength ||
  compareText(b.signal.event_date, a.signal.event_date) ||
  compareText(a.signal.signal_id, b.signal.signal_id)

const newestFirst = (a: SignalEntry, b: SignalEntry): number =>
  compareText(b.signal.event_date, a.signal.event_date) || compareText(a.signal.signal_id, b.signal.signal_id)

// An optional field is left out, not set to undefined, so the exact-optional types hold.
const withOptional = <K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> =>
  value === undefined ? {} : ({ [key]: value } as Record<K, V>)

// The signal types the catalogue marks not_available, from the raw catalogue.json texts. The decoder keeps no
// availability field, so the page reads it here. Such a type is context, not a switch signal (the data
// contract's amendment 2), so the board leaves its signals out.
export const unavailableTypes = (catalogueTexts: ReadonlyArray<string>): ReadonlySet<string> =>
  new Set(
    catalogueTexts.flatMap((text) =>
      (JSON.parse(text) as ReadonlyArray<{ readonly type: string; readonly availability?: string }>)
        .filter((entry) => entry.availability === "not_available")
        .map((entry) => entry.type)
    )
  )

export const boardOf = (findings: Findings, inputs: ProspectInputs = {}): ProspectBoard => {
  const claims = byId(findings.claims, (claim) => claim.claim_id)
  const sources = byId(findings.sources, (source) => source.source_id)
  const competitors = byId(findings.competitors, (competitor) => competitor.competitor_id)
  const catalogue = byId(findings.catalogue, (entry) => entry.type)
  const asOf = latest(findings.signals.map((signal) => signal.observed_at))
  const unavailable = inputs.unavailable ?? new Set<string>()

  // A claim's sources, each once, in the order the claims cite them.
  const sourcesOf = (claimIds: ReadonlyArray<string>): ReadonlyArray<Source> => {
    const seen = new Set<string>()
    const found: Array<Source> = []
    for (const claimId of claimIds) {
      for (const sourceId of claims.get(claimId)?.cited_source_ids ?? []) {
        const source = sources.get(sourceId)
        if (source !== undefined && !seen.has(sourceId)) {
          seen.add(sourceId)
          found.push(source)
        }
      }
    }
    return found
  }

  const entryOf = (signal: Signal): SignalEntry => {
    const entry = catalogue.get(signal.type)
    return {
      signal,
      label: entry?.definition ?? signal.type,
      inWindow: inWindowOn(signal, entry?.window_months, asOf),
      sources: sourcesOf(signal.claim_ids)
    }
  }

  const rows: Array<ProspectRow> = []
  let excluded = 0
  for (const prospect of findings.prospects) {
    if (prospect.likely_existing_account) {
      excluded++
      continue
    }
    const timeline = findings.signals
      .filter((signal) => signal.subject.kind === "prospect" && signal.subject.id === prospect.prospect_id)
      .filter((signal) => !unavailable.has(signal.type))
      .map(entryOf)
      .sort(newestFirst)
    const topSignal = timeline.filter((entry) => entry.inWindow).sort(strongestFirst)[0]
    const score = inputs.scores?.[prospect.prospect_id]
    const brief = inputs.briefs?.[prospect.prospect_id]
    const provider = prospect.current_provider === undefined ? undefined : competitors.get(prospect.current_provider)?.name
    rows.push({
      prospect,
      ...withOptional("provider", provider),
      links: findings.links
        .filter((link) => link.prospect_id === prospect.prospect_id)
        .map((link) => ({
          kind: link.kind,
          competitor: competitors.get(link.competitor_id)?.name ?? link.competitor_id,
          basis: link.basis
        })),
      ...withOptional("score", score),
      timeline,
      ...withOptional("topSignal", topSignal),
      sources: sourcesOf(prospect.claim_ids),
      ...withOptional("whyNow", brief?.whyNow),
      ...withOptional("opener", brief?.opener)
    })
  }

  return {
    rows,
    areas: Areas.filter((area) => rows.some((row) => row.prospect.area === area)),
    sectors: [...new Set(rows.map((row) => row.prospect.sector))].sort(compareText),
    signalTypes: findings.catalogue
      .filter((entry) => !unavailable.has(entry.type))
      .map((entry) => ({ type: entry.type, label: entry.definition })),
    unranked: findings.prospects
      .filter((prospect) => prospect.likely_existing_account)
      .map((prospect) => prospect),
    excluded,
    ...withOptional("asOf", asOf),
    scored: rows.some((row) => row.score !== undefined)
  }
}

// ---------------------------------------------------------------------------------------------------
// Filtering and ranking
// ---------------------------------------------------------------------------------------------------

// The fleet size, then the distance: the order of the "fleet" sort, and the score sort's tie-break.
const byFleetThenDistance = (a: ProspectRow, b: ProspectRow): number =>
  b.prospect.fleet_size.min - a.prospect.fleet_size.min ||
  b.prospect.fleet_size.max - a.prospect.fleet_size.max ||
  a.prospect.distance_km - b.prospect.distance_km ||
  compareText(a.prospect.prospect_id, b.prospect.prospect_id)

const byDistanceThenFleet = (a: ProspectRow, b: ProspectRow): number =>
  a.prospect.distance_km - b.prospect.distance_km || byFleetThenDistance(a, b)

// A row with no score sorts after every scored row. Until scores exist, the score sort is the fleet order.
const byScore = (a: ProspectRow, b: ProspectRow): number =>
  (b.score?.total ?? -1) - (a.score?.total ?? -1) || byFleetThenDistance(a, b)

const comparers: Readonly<Record<ProspectSort, (a: ProspectRow, b: ProspectRow) => number>> = {
  score: byScore,
  distance: byDistanceThenFleet,
  fleet: byFleetThenDistance
}

export const matches = (search: ProspectSearch) => (row: ProspectRow): boolean =>
  (search.area === undefined || row.prospect.area === search.area) &&
  (search.sector === undefined || search.sector === "" || row.prospect.sector === search.sector) &&
  (search.fleet === undefined || row.prospect.fleet_size.min >= search.fleet) &&
  (search.signal === undefined || search.signal === "" ||
    row.timeline.some((entry) => entry.inWindow && entry.signal.type === search.signal)) &&
  (search.minScore === undefined || (row.score !== undefined && row.score.total >= search.minScore))

// The rows the search keeps, in the search's order. A new array; the board is not changed.
export const visibleRows = (board: ProspectBoard, search: ProspectSearch): ReadonlyArray<ProspectRow> =>
  board.rows.filter(matches(search)).sort(comparers[search.sort])

export const isFiltered = (search: ProspectSearch): boolean =>
  search.area !== undefined ||
  (search.sector !== undefined && search.sector !== "") ||
  search.fleet !== undefined ||
  (search.signal !== undefined && search.signal !== "") ||
  search.minScore !== undefined

export const findRow = (board: ProspectBoard, id: string): ProspectRow | undefined =>
  board.rows.find((row) => row.prospect.prospect_id === id)

// The prospect an id names on the board, ranked or not, or none when the research has no record of it.
export const prospectOf = (board: ProspectBoard, id: string): Prospect | undefined =>
  findRow(board, id)?.prospect ?? board.unranked.find((prospect) => prospect.prospect_id === id)

// ---------------------------------------------------------------------------------------------------
// The filter controls' edits. A control's text becomes a field of the URL's search: an area that the contract
// names, a whole number up to a bound, or a text. An empty box clears its filter. A value the control cannot
// take is no change, so a reader typing "1" then "15" keeps the filter that "1" set, and "150" does not clear it.
// ---------------------------------------------------------------------------------------------------

export type FilterEdit =
  | { readonly _tag: "ChangedArea"; readonly area: string }
  | { readonly _tag: "ChangedSector"; readonly sector: string }
  | { readonly _tag: "ChangedFleet"; readonly fleet: string }
  | { readonly _tag: "ChangedSignal"; readonly signal: string }
  | { readonly _tag: "ChangedMinScore"; readonly minScore: string }
  | { readonly _tag: "ChangedSort"; readonly sort: ProspectSort }
  | { readonly _tag: "ClearedFilters" }

// The contract's area named by the control's text, or none: "" is the "any area" choice.
export const areaOf = (text: string): (typeof Areas)[number] | undefined => Areas.find((area) => area === text)

// A whole number of up to three digits and at most `most`, or none. Printing a number and parsing it back
// gives the number.
export const wholeNumber = (text: string, most: number): number | undefined => {
  if (!/^\d{1,3}$/.test(text)) return undefined
  const value = Number(text)
  return value <= most ? value : undefined
}

// The patch to the URL's search that an edit makes, for Router.patchSearch: a field set to undefined is
// removed, and a field the edit does not name is not in the patch, so the other filters stay as they are.
// The default sort is left out, because the search's decoding default fills it in.
export const searchPatchOf = (edit: FilterEdit): Readonly<Record<string, unknown>> => {
  const number = (field: "fleet" | "minScore", text: string, most: number): Readonly<Record<string, unknown>> => {
    if (text.trim() === "") return { [field]: undefined }
    const value = wholeNumber(text, most)
    return value === undefined ? {} : { [field]: value }
  }
  switch (edit._tag) {
    case "ChangedArea": {
      if (edit.area === "") return { area: undefined }
      const area = areaOf(edit.area)
      return area === undefined ? {} : { area }
    }
    case "ChangedSector":
      return { sector: edit.sector || undefined }
    case "ChangedFleet":
      return number("fleet", edit.fleet, 999)
    case "ChangedSignal":
      return { signal: edit.signal || undefined }
    case "ChangedMinScore":
      return number("minScore", edit.minScore, 100)
    case "ChangedSort":
      return { sort: edit.sort === "score" ? undefined : edit.sort }
    case "ClearedFilters":
      return { area: undefined, sector: undefined, fleet: undefined, signal: undefined, minScore: undefined, sort: undefined }
  }
}

// A signal type's name as a reader sees it: "competitor_closed" reads "competitor closed". The catalogue names
// its types in snake_case, and a fixture may use hyphens, so both separators read as spaces.
export const typeLabel = (type: string): string => type.replace(/[-_]/g, " ")
