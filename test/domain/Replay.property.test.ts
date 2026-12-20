import type { RunManifest, RunStep } from "#domain/Findings"
import { cardViewsAt, isReconstructedStep, type ReplayInput, TARGET_MS, tallyAt, timelineOf } from "#domain/Replay"
import fc from "fast-check"
import { describe, expect, it } from "vitest"

// Generated runs: any mix of steps, times, outcomes and attempt counts, on two topics, some with
// reconstructed times. The ledger is a fixed two-source one, so a step may cite either source.
const BASE = Date.UTC(2026, 11, 19, 9, 0, 0)
const iso = (offsetMs: number) => new Date(BASE + offsetMs).toISOString()
const SOURCES = ["fixture-source-1", "fixture-source-2"] as const

const stepArb = fc.record({
  kind: fc.constantFrom<RunStep["kind"]>("search", "fetch", "parse", "derive"),
  startSec: fc.integer({ min: 0, max: 30 }),
  lengthSec: fc.integer({ min: 0, max: 20 }),
  outcome: fc.constantFrom<RunStep["outcome"]>("success", "retry", "failure"),
  attempts: fc.integer({ min: 1, max: 4 }),
  reconstructed: fc.boolean(),
  source: fc.option(fc.constantFrom(...SOURCES), { nil: undefined })
})

const runArb = fc.record({
  topic: fc.constantFrom("fixture", "fleet-competitors"),
  steps: fc.array(stepArb, { minLength: 1, maxLength: 6 })
})

const manifestsArb = fc.array(runArb, { minLength: 1, maxLength: 4 }).map((runs) =>
  runs.map((run, runIndex): RunManifest => {
    const steps: Array<RunStep> = run.steps.map((step, index) => {
      const started = step.startSec * 1000
      const finished = started + step.lengthSec * 1000
      const base = {
        step_id: `step-${index}`,
        label: `Step ${index}`,
        kind: step.kind,
        started_at: iso(started),
        finished_at: iso(finished),
        outcome: step.outcome,
        attempts: step.attempts
      }
      const withSource = step.source === undefined ? base : { ...base, source_id: step.source }
      return step.reconstructed ? { ...withSource, note: "Times reconstructed from the run log" } : withSource
    })
    const starts = steps.map((step) => Date.parse(step.started_at))
    const ends = steps.map((step) => Date.parse(step.finished_at))
    return {
      run_id: `run-${runIndex}`,
      topic: run.topic,
      started_at: iso(Math.min(...starts)),
      finished_at: iso(Math.max(...ends)),
      steps
    }
  })
)

const ledgerFor = (manifests: ReadonlyArray<RunManifest>): ReplayInput => ({
  manifests,
  sources: [
    { source_id: "fixture-source-1", host: "example.com" },
    { source_id: "fixture-source-2", host: "example.org" }
  ],
  evidence: [
    { evidence_id: "evidence-1", source_id: "fixture-source-1" },
    { evidence_id: "evidence-2", source_id: "fixture-source-2" }
  ],
  claims: [
    { claim_id: "claim-1", cited_source_ids: ["fixture-source-1"] },
    { claim_id: "claim-2", cited_source_ids: ["fixture-source-1", "fixture-source-2"] }
  ],
  records: [["claim-1"], ["claim-2"]]
})

const TOPICS = ["all", "fixture", "fleet-competitors"] as const
const expectedFinal = { success: "success", retry: "retried", failure: "failure" } as const

describe("replay timeline properties", () => {
  it("orders the events by time, and every event falls inside the replay", () => {
    fc.assert(fc.property(manifestsArb, fc.constantFrom(...TOPICS), (manifests, topic) => {
      const timeline = timelineOf(ledgerFor(manifests), topic)
      for (let i = 1; i < timeline.events.length; i++) {
        expect(timeline.events[i - 1]!.at).toBeLessThanOrEqual(timeline.events[i]!.at)
      }
      for (const event of timeline.events) {
        expect(event.at).toBeGreaterThanOrEqual(0)
        expect(event.at).toBeLessThanOrEqual(timeline.durationMs)
      }
    }))
  })

  it("starts every card once, retries it between its attempts, and finishes it last", () => {
    fc.assert(fc.property(manifestsArb, fc.constantFrom(...TOPICS), (manifests, topic) => {
      const timeline = timelineOf(ledgerFor(manifests), topic)
      for (const card of timeline.cards) {
        const events = timeline.events.filter((event) => event.card === card.id)
        expect(events[0]?.kind).toBe("started")
        expect(events[events.length - 1]?.kind).toBe("finished")
        expect(events.filter((event) => event.kind === "started")).toHaveLength(1)
        expect(events.filter((event) => event.kind === "finished")).toHaveLength(1)
        expect(events.every((event) => event.at >= card.startMs && event.at <= card.endMs)).toBe(true)
      }
    }))
  })

  it("ends every step in its outcome, with the attempt count the run recorded", () => {
    fc.assert(fc.property(manifestsArb, fc.constantFrom(...TOPICS), (manifests, topic) => {
      const input = ledgerFor(manifests)
      const timeline = timelineOf(input, topic)
      const final = cardViewsAt(timeline, timeline.durationMs)
      for (const view of final) {
        const retried = timeline.events.filter((event) => event.card === view.card.id && event.kind === "retried")
        expect(retried.length + 1).toBe(view.card.attempts)
        expect(view.status).toBe(expectedFinal[view.card.outcome])
        expect(view.attempt).toBe(view.card.attempts)
      }
    }))
  })

  it("never puts two overlapping cards in one lane, and uses as many lanes as the deepest overlap", () => {
    fc.assert(fc.property(manifestsArb, fc.constantFrom(...TOPICS), (manifests, topic) => {
      const timeline = timelineOf(ledgerFor(manifests), topic)
      for (const a of timeline.cards) {
        for (const b of timeline.cards) {
          if (a === b || a.lane !== b.lane) continue
          expect(a.endMs <= b.startMs || b.endMs <= a.startMs).toBe(true)
        }
      }
      // The deepest overlap: the most cards that must share an instant. Two cards overlap when each starts before the
      // other ends. A step of no duration overlaps only the cards that run strictly through its instant.
      const depth = Math.max(0, ...timeline.cards.map((card) => {
        const at = card.startMs
        const covering = timeline.cards.filter((other) => other.startMs <= at && at < other.endMs).length
        const through = timeline.cards.filter((other) => other.startMs < at && at < other.endMs).length
        const instant = card.endMs === card.startMs && card.startMs === at
        return instant ? Math.max(covering, through + 1) : covering
      }))
      expect(timeline.lanes).toBe(depth)
    }))
  })

  it("moves a card forward only: queued, then running, then final", () => {
    const order = { queued: 0, running: 1, retrying: 1, success: 2, retried: 2, failure: 2 } as const
    fc.assert(fc.property(manifestsArb, fc.constantFrom(...TOPICS), (manifests, topic) => {
      const timeline = timelineOf(ledgerFor(manifests), topic)
      const steps = 24
      const ranks = new Map<string, number>()
      for (let i = 0; i <= steps; i++) {
        const elapsed = Math.round((timeline.durationMs * i) / steps)
        for (const view of cardViewsAt(timeline, elapsed)) {
          const rank = order[view.status]
          expect(rank).toBeGreaterThanOrEqual(ranks.get(view.card.id) ?? 0)
          ranks.set(view.card.id, rank)
        }
      }
    }))
  })

  it("counts the ledger up only as steps finish, never past its totals", () => {
    fc.assert(fc.property(manifestsArb, fc.constantFrom(...TOPICS), (manifests, topic) => {
      const input = ledgerFor(manifests)
      const timeline = timelineOf(input, topic)
      const steps = 24
      let previous = { sources: 0, evidence: 0, claims: 0, records: 0 }
      for (let i = 0; i <= steps; i++) {
        const tally = tallyAt(input, timeline, Math.round((timeline.durationMs * i) / steps))
        expect(tally.sources).toBeGreaterThanOrEqual(previous.sources)
        expect(tally.evidence).toBeGreaterThanOrEqual(previous.evidence)
        expect(tally.claims).toBeGreaterThanOrEqual(previous.claims)
        expect(tally.records).toBeGreaterThanOrEqual(previous.records)
        previous = tally
      }
      expect(previous.sources).toBeLessThanOrEqual(input.sources.length)
      expect(previous.evidence).toBeLessThanOrEqual(input.evidence.length)
      expect(previous.claims).toBeLessThanOrEqual(input.claims.length)
      expect(previous.records).toBeLessThanOrEqual(input.records.length)
    }))
  })

  it("draws every measured step at its real start and duration, on one scale", () => {
    fc.assert(fc.property(manifestsArb, fc.constantFrom(...TOPICS), (manifests, topic) => {
      const timeline = timelineOf(ledgerFor(manifests), topic)
      const runs = manifests.filter((run) => topic === "all" || run.topic === topic)
      // The stated scale: the longest measured span of a run (first measured start to last measured finish) fits TARGET_MS.
      const measuredOf = (run: RunManifest) => run.steps.filter((step) => !isReconstructedStep(run, step))
      const spans = runs.map((run) => {
        const measured = measuredOf(run)
        if (measured.length === 0) return 0
        return Math.max(...measured.map((step) => Date.parse(step.finished_at))) -
          Math.min(...measured.map((step) => Date.parse(step.started_at)))
      }).filter((span) => span > 0)
      const scale = spans.length === 0 ? 1 : TARGET_MS / Math.max(...spans)
      // A run's measured steps are placed from its first measured start.
      const runKey = (run: RunManifest) => `${run.topic}/${run.run_id}`
      const origin = new Map(runs.map((run) => [
        runKey(run),
        Math.min(...measuredOf(run).map((step) => Date.parse(step.started_at)), Infinity)
      ]))
      const byId = new Map<string, { run: RunManifest; step: RunStep }>()
      for (const run of runs) for (const step of run.steps) byId.set(`${runKey(run)}/${step.step_id}`, { run, step })
      for (const card of timeline.cards) {
        const entry = byId.get(card.id)!
        if (card.reconstructed) continue
        const start = Date.parse(entry.step.started_at)
        const finish = Date.parse(entry.step.finished_at)
        // Each drawn edge is rounded to the millisecond: one ms of slack per edge.
        expect(Math.abs((card.endMs - card.startMs) - scale * (finish - start))).toBeLessThanOrEqual(1)
        expect(Math.abs(card.startMs - scale * (start - origin.get(runKey(entry.run))!))).toBeLessThanOrEqual(1)
      }
    }))
  })
})
