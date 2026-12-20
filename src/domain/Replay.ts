import { type Findings, RunManifest, type RunStep } from "#domain/Findings"
import { Schema } from "effect"

// The replay of the research run, as pure data. A timeline is made from the run manifests' steps: each
// step is a card with a start and an end on one replay clock, its lane, and its events (started, one
// retry for each attempt after the first, finished). Card states and ledger counts are read off the
// timeline at any moment, so the component only moves one number, `elapsed`, and Effect's clock drives
// that. Nothing here reads a clock, a DOM or the network.

// The topic that gives every run together.
export const ALL_TOPICS = "all"

// The replay's length at 1x for the longest real run, in milliseconds. Real runs are scaled to it.
export const TARGET_MS = 9000
// The pause after the last card, before the replay stops.
export const END_MS = 600
// The clock ticks this often, and each tick moves the replay by this much at 1x.
export const TICK_MS = 100
// A reconstructed step is staggered by order, one after another, each STAGGER_MS long (less when the run has
// many reconstructed steps, so they still fit the replay).
export const STAGGER_MS = 900

// Reconstruction, per step. A step's times are reconstructed when:
//   1. its own note makes a timing claim: one sentence of it says a time was reconstructed, estimated,
//      approximated or rebuilt (case-insensitive), and names a time (timing, time, timestamp, started, ...).
//      The sentence test keeps "a 25 km driving estimate" from flagging a distance as a time;
//   2. or the run's note makes that claim about the whole run, and the step has no note of its own. A run note
//      that names a step by its id ("s001-s060") speaks about those steps, which carry their own notes, so it is
//      not a whole-run claim.
// A step with neither is measured, and keeps the start and finish its manifest records.
const RECONSTRUCTION = /reconstruct|estimat|approximat|rebuilt/i
const TIMING = /\btimings?\b|\btimes?\b|\btimestamps?\b|\bstart(ed|s)?\b|\bfinish(ed|es)?\b|\bclock\b/i
const claimsReconstruction = (note: string | undefined): boolean =>
  note !== undefined && note.split(/[.;!?]/).some((sentence) => RECONSTRUCTION.test(sentence) && TIMING.test(sentence))
const namesAStep = (run: RunManifest): boolean =>
  run.steps.some((step) => (run.note ?? "").includes(step.step_id))
export const isReconstructedStep = (run: RunManifest, step: RunStep): boolean =>
  step.note !== undefined ? claimsReconstruction(step.note) : claimsReconstruction(run.note) && !namesAStep(run)

// The ledger the counts read: the sources (with the host of each locator only), the evidence and claims that
// cite them, and the records, each as the ids of the claims it states. Built by `replayInputOf`.
export const ReplaySource = Schema.Struct({ source_id: Schema.String, host: Schema.String })
export const ReplayEvidence = Schema.Struct({ evidence_id: Schema.String, source_id: Schema.String })
export const ReplayClaim = Schema.Struct({
  claim_id: Schema.String,
  cited_source_ids: Schema.Array(Schema.String)
})
export const ReplayInput = Schema.Struct({
  manifests: Schema.Array(RunManifest),
  sources: Schema.Array(ReplaySource),
  evidence: Schema.Array(ReplayEvidence),
  claims: Schema.Array(ReplayClaim),
  records: Schema.Array(Schema.Array(Schema.String))
})
export type ReplayInput = typeof ReplayInput.Type

// The state a card shows. `queued` before its start; `running` and `retrying` while it runs (`retrying`
// between its attempts); then the final state its outcome gives.
export type CardStatus = "queued" | "running" | "retrying" | "success" | "retried" | "failure"

export interface Card {
  readonly id: string
  readonly topic: string
  readonly label: string
  readonly kind: RunStep["kind"]
  readonly host: string | undefined
  readonly sourceId: string | undefined
  readonly attempts: number
  readonly outcome: RunStep["outcome"]
  readonly lane: number
  // The card's place in its lane, counted from the left in order of start.
  readonly slot: number
  readonly startMs: number
  readonly endMs: number
  readonly reconstructed: boolean
}

export interface ReplayEvent {
  readonly at: number
  readonly card: string
  readonly kind: "started" | "retried" | "finished"
  readonly attempt: number
}

export interface Timeline {
  readonly cards: ReadonlyArray<Card>
  readonly events: ReadonlyArray<ReplayEvent>
  readonly durationMs: number
  readonly lanes: number
  // How many of the cards are reconstructed. The page says "N of M steps have reconstructed times".
  readonly reconstructedSteps: number
}

export interface CardView {
  readonly card: Card
  readonly status: CardStatus
  // The attempt in progress: 0 before the start, and the run's attempts once final.
  readonly attempt: number
  readonly progress: number
}

export interface Tally {
  readonly sources: number
  readonly evidence: number
  readonly claims: number
  readonly records: number
}

// The topics the replay offers: all of them first, then each topic that has a run, in name order.
export const topicsOf = (input: ReplayInput): ReadonlyArray<string> => [
  ALL_TOPICS,
  ...[...new Set(input.manifests.map((run) => run.topic))].sort()
]

// The host of a locator: its domain only, without a leading www. Never a path or a query.
export const hostOf = (locator: string): string => {
  try {
    return new URL(locator).hostname.replace(/^www\./, "")
  } catch {
    return ""
  }
}

// The ledger the replay counts, from the decoded findings. A source keeps its host, and nothing else
// of its locator reaches the view.
export const replayInputOf = (findings: Findings): ReplayInput => ({
  manifests: findings.manifests,
  sources: findings.sources.map((source) => ({ source_id: source.source_id, host: hostOf(source.canonical_locator) })),
  evidence: findings.evidence.map((item) => ({ evidence_id: item.evidence_id, source_id: item.source_id })),
  claims: findings.claims.map((claim) => ({ claim_id: claim.claim_id, cited_source_ids: claim.cited_source_ids })),
  records: [
    ...findings.segments.map((segment) => [
      ...(segment.size?.claim_ids ?? []),
      ...segment.drivers.flatMap((driver) => driver.claim_ids)
    ]),
    ...findings.channelPlays.map((play) => play.claim_ids),
    ...findings.competitors.map((competitor) => competitor.claim_ids),
    ...findings.prospects.map((prospect) => prospect.claim_ids),
    ...findings.signals.map((signal) => signal.claim_ids),
    ...findings.links.map((link) => link.claim_ids)
  ]
})

// A step's label with every full URL in it reduced to the URL's host, as a source is. Real labels name their
// page ("Crane dump of https://..."), and a full locator must not reach the view.
export const labelOf = (label: string): string =>
  label.replace(/https?:\/\/\S+/g, (match) => {
    const trailing = /[.,;:)]*$/.exec(match)?.[0] ?? ""
    const host = hostOf(match.slice(0, match.length - trailing.length))
    return `${host === "" ? "a web page" : host}${trailing}`
  })

const millis = (iso: string): number => Date.parse(iso)

// The measured steps of a run: those whose times are not reconstructed.
const measuredSteps = (run: RunManifest): ReadonlyArray<RunStep> =>
  run.steps.filter((step) => !isReconstructedStep(run, step))

// The scale from real time to replay time: the longest measured span of a run (from its first measured start to
// its last measured finish) fits TARGET_MS. One scale serves every measured step of the timeline.
const scaleOf = (runs: ReadonlyArray<RunManifest>): number => {
  const spans = runs
    .map((run) => {
      const measured = measuredSteps(run)
      if (measured.length === 0) return 0
      return Math.max(...measured.map((step) => millis(step.finished_at))) -
        Math.min(...measured.map((step) => millis(step.started_at)))
    })
    .filter((span) => span > 0)
  return spans.length === 0 ? 1 : TARGET_MS / Math.max(...spans)
}

// Greedy lanes: cards sorted by start take the first lane that is free by their start. That is the fewest
// lanes any layout can use, and no two cards in one lane overlap.
const laneCards = (cards: ReadonlyArray<Omit<Card, "lane" | "slot">>): { cards: Array<Card>; lanes: number } => {
  const laneEnds: Array<number> = []
  const laneSize: Array<number> = []
  const placed = cards.map((card): Card => {
    let lane = laneEnds.findIndex((end) => end <= card.startMs)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(card.endMs)
      laneSize.push(0)
    } else {
      laneEnds[lane] = card.endMs
    }
    const slot = laneSize[lane] ?? 0
    laneSize[lane] = slot + 1
    return { ...card, lane, slot }
  })
  return { cards: placed, lanes: laneEnds.length }
}

const finalStatus = (outcome: RunStep["outcome"]): CardStatus =>
  outcome === "success" ? "success" : outcome === "retry" ? "retried" : "failure"

const KIND_ORDER = { started: 0, retried: 1, finished: 2 } as const

// The timeline of the runs of one topic (or of all of them): cards on one replay clock, with their events.
// A topic with no runs has an empty timeline.
export const timelineOf = (input: ReplayInput, topic: string): Timeline => {
  const runs = input.manifests.filter((run) => topic === ALL_TOPICS || run.topic === topic)
  if (runs.length === 0) return { cards: [], events: [], durationMs: 0, lanes: 0, reconstructedSteps: 0 }
  const hosts = new Map(input.sources.map((source) => [source.source_id, source.host]))
  const scale = scaleOf(runs)

  const plain: Array<Omit<Card, "lane" | "slot">> = runs.flatMap((run) => {
    // A measured step sits at its real offset from the run's first measured start, drawn at the scale, with its
    // real duration. A reconstructed step takes the next place in order, and a fixed short span.
    const measured = measuredSteps(run)
    const origin = measured.length === 0 ? 0 : Math.min(...measured.map((step) => millis(step.started_at)))
    const reconstructedCount = run.steps.length - measured.length
    const stagger = Math.max(1, Math.round(Math.min(STAGGER_MS, TARGET_MS / Math.max(1, reconstructedCount))))
    let nextStagger = 0
    return run.steps.map((step): Omit<Card, "lane" | "slot"> => {
      const reconstructed = isReconstructedStep(run, step)
      const startMs = reconstructed
        ? nextStagger * stagger
        : Math.round((millis(step.started_at) - origin) * scale)
      const spanMs = reconstructed
        ? stagger
        : Math.round((millis(step.finished_at) - millis(step.started_at)) * scale)
      if (reconstructed) nextStagger += 1
      const sourceId = step.source_id
      return {
        id: `${run.topic}/${run.run_id}/${step.step_id}`,
        topic: run.topic,
        label: labelOf(step.label),
        kind: step.kind,
        host: sourceId === undefined ? undefined : hosts.get(sourceId),
        sourceId,
        attempts: step.attempts,
        outcome: step.outcome,
        startMs,
        endMs: startMs + spanMs,
        reconstructed
      }
    })
  })

  const sorted = [...plain].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs || (a.id < b.id ? -1 : 1))
  const { cards, lanes } = laneCards(sorted)

  const events: Array<ReplayEvent> = cards.flatMap((card) => {
    const span = card.endMs - card.startMs
    const retries = Array.from({ length: card.attempts - 1 }, (_, index): ReplayEvent => ({
      at: card.startMs + Math.round((span * (index + 1)) / card.attempts),
      card: card.id,
      kind: "retried",
      attempt: index + 2
    }))
    return [
      { at: card.startMs, card: card.id, kind: "started", attempt: 1 },
      ...retries,
      { at: card.endMs, card: card.id, kind: "finished", attempt: card.attempts }
    ]
  })
  events.sort((a, b) =>
    a.at - b.at || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.card < b.card ? -1 : a.card > b.card ? 1 : 0)
  )

  const end = Math.max(...cards.map((card) => card.endMs))
  return {
    cards,
    events,
    durationMs: end + END_MS,
    lanes,
    reconstructedSteps: cards.filter((card) => card.reconstructed).length
  }
}

// Each card at `elapsed`: queued before its start, running from it, retrying while between its attempts
// (the attempt counter counts up through them), and its final state from its end.
export const cardViewsAt = (timeline: Timeline, elapsed: number): ReadonlyArray<CardView> =>
  timeline.cards.map((card): CardView => {
    if (elapsed < card.startMs) return { card, status: "queued", attempt: 0, progress: 0 }
    if (elapsed >= card.endMs) return { card, status: finalStatus(card.outcome), attempt: card.attempts, progress: 1 }
    const retries = timeline.events.filter((event) =>
      event.card === card.id && event.kind === "retried" && event.at <= elapsed
    ).length
    const attempt = 1 + retries
    const progress = (elapsed - card.startMs) / (card.endMs - card.startMs)
    return { card, status: attempt > 1 ? "retrying" : "running", attempt, progress }
  })

// The ledger counts at `elapsed`. A step that succeeds (or succeeds on a retry) fetches its source when it
// finishes; a failed step fetches nothing. A claim is in once every source it cites is fetched, and a record
// is in once every claim it states is in.
export const tallyAt = (input: ReplayInput, timeline: Timeline, elapsed: number): Tally => {
  const fetched = new Set(
    timeline.cards
      .filter((card) => card.sourceId !== undefined && card.endMs <= elapsed && card.outcome !== "failure")
      .map((card) => card.sourceId)
  )
  const sources = input.sources.filter((source) => fetched.has(source.source_id)).length
  const evidence = input.evidence.filter((item) => fetched.has(item.source_id)).length
  // An empty list is not a claim with sources, nor a record with claims, so it never counts as in.
  const claims = new Set(
    input.claims
      .filter((claim) => claim.cited_source_ids.length > 0 && claim.cited_source_ids.every((id) => fetched.has(id)))
      .map((claim) => claim.claim_id)
  )
  const records = input.records.filter((ids) => ids.length > 0 && ids.every((id) => claims.has(id))).length
  return { sources, evidence, claims: claims.size, records }
}

// The moments a step can stop at: the start, each event, and the end. `next` is the first one after
// `elapsed`, and `previous` the last one before it; at the ends they stay put.
export const stepTarget = (timeline: Timeline, elapsed: number, direction: "next" | "previous"): number => {
  const moments = [...new Set([0, ...timeline.events.map((event) => event.at), timeline.durationMs])].sort((a, b) => a - b)
  if (direction === "next") return moments.find((moment) => moment > elapsed) ?? timeline.durationMs
  const earlier = moments.filter((moment) => moment < elapsed)
  return earlier[earlier.length - 1] ?? 0
}
