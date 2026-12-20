import { decodeFindings } from "#domain/Findings"
import { type Card, cardViewsAt, hostOf, replayInputOf, stepTarget, tallyAt, timelineOf, topicsOf } from "#domain/Replay"
import { describe, expect, it } from "vitest"
import { fixtureTopic } from "./findings-fixture.ts"
import { methodInput, mixedInput, richRun } from "./method-fixture.ts"

// The rich run, at 1x on its own: a 20 second run stretched to the replay's 9 seconds, so its scale is 0.45.
// Its steps, in order, with their replay times in milliseconds:
//   search-directory         0 to 900      success, one attempt
//   fetch-fixture-source     900 to 4050   retry, three attempts (pulses at 1950 and 3000)
//   fetch-second-page        450 to 1800   failure, two attempts (pulse at 1125), on fixture-source-1
//   parse-listing-rows       4050 to 5400  success
//   derive-segments          5400 to 9000  success
describe("timelineOf", () => {
  it("gives one card per step of the topic's runs, in order of start, with its label and host", () => {
    const timeline = timelineOf(methodInput(), "fixture")
    expect(timeline.cards.map((card) => card.label)).toEqual([
      "Search the example directory",
      "Fetch the second page of the listing",
      "Fetch the fleet directory listing",
      "Parse the listing rows",
      "Derive the segments from the rows"
    ])
    const fetch = timeline.cards.find((card) => card.id.endsWith("fetch-fixture-source"))
    expect(fetch?.host).toBe("example.com")
    expect(fetch?.kind).toBe("fetch")
  })

  it("lays concurrent cards in lanes, and the lanes never overlap", () => {
    const timeline = timelineOf(methodInput(), "fixture")
    expect(timeline.lanes).toBe(2)
    for (const a of timeline.cards) {
      for (const b of timeline.cards) {
        if (a === b || a.lane !== b.lane) continue
        expect(a.endMs <= b.startMs || b.endMs <= a.startMs).toBe(true)
      }
    }
  })

  it("ends a retried card at its outcome and counts its attempts", () => {
    const timeline = timelineOf(methodInput(), "fixture")
    const fetch = timeline.cards.find((card) => card.id.endsWith("fetch-fixture-source"))
    expect(fetch).toMatchObject({ attempts: 3, outcome: "retry", startMs: 900, endMs: 4050 })
    const retries = timeline.events.filter((event) => event.card === fetch?.id && event.kind === "retried")
    expect(retries.map((event) => event.at)).toEqual([1950, 3000])
    expect(retries.map((event) => event.attempt)).toEqual([2, 3])
  })

  it("staggers the steps of a run whose times are reconstructed, and counts them", () => {
    const timeline = timelineOf(methodInput(), "fleet-competitors")
    expect(timeline.reconstructedSteps).toBe(3)
    expect(timeline.cards.map((card) => card.startMs)).toEqual([0, 900, 1800])
    expect(timeline.cards.every((card) => card.reconstructed)).toBe(true)
  })

  it("does not flag a run whose steps carry no reconstruction note", () => {
    const timeline = timelineOf({ ...methodInput(), manifests: [richRun()] }, "fixture")
    expect(timeline.reconstructedSteps).toBe(0)
  })

  it("scopes to one topic, and gives every topic together under all", () => {
    const input = methodInput()
    expect(topicsOf(input)).toEqual(["all", "fixture", "fleet-competitors"])
    expect(timelineOf(input, "fixture").cards).toHaveLength(5)
    expect(timelineOf(input, "fleet-competitors").cards).toHaveLength(3)
    expect(timelineOf(input, "all").cards).toHaveLength(8)
  })

  it("gives an empty timeline for a topic with no runs", () => {
    const timeline = timelineOf(methodInput(), "no-such-topic")
    expect(timeline).toMatchObject({ cards: [], events: [], durationMs: 0, lanes: 0 })
  })
})

// A card's slot: its place in its lane, in order of start. Read through an intersection so the test states the
// property the layout needs without widening Card for every caller.
const slotOf = (card: Card) => (card as Card & { readonly slot?: number }).slot

// The lane-row layout and the run-note rule.
describe("replay layout", () => {
  it("gives each card a slot in its lane, in order of start", () => {
    const timeline = timelineOf(methodInput(), "fixture")
    const lane = (index: number) => timeline.cards.filter((card) => card.lane === index)
    expect(lane(0).map((card) => [card.label, slotOf(card)])).toEqual([
      ["Search the example directory", 0],
      ["Fetch the fleet directory listing", 1],
      ["Parse the listing rows", 2],
      ["Derive the segments from the rows", 3]
    ])
    expect(lane(1).map((card) => slotOf(card))).toEqual([0])
  })

  it("runs a reconstructed run one step after another, in a single lane", () => {
    const timeline = timelineOf(methodInput(), "fleet-competitors")
    expect(timeline.lanes).toBe(1)
    expect(timeline.cards.map((card) => card.endMs)).toEqual([900, 1800, 2700])
  })

  it("reconstructs the steps with no note of their own when a run's note says the whole run was", () => {
    const input = methodInput()
    const noted = { ...input, manifests: [{ ...richRun(), note: "Timings reconstructed after the run" }] }
    expect(timelineOf(noted, "fixture").reconstructedSteps).toBe(3)
  })
})

describe("card labels", () => {
  // Real steps name their page in the label ("Crane dump of https://..."). A full locator never reaches the view.
  it("reduces a full URL in a step's label to its host", () => {
    const first = richRun().steps[0]
    const labelled = { ...richRun(), steps: [{ ...first!, label: "Crane dump of https://www.example.org/listing?x=1" }] }
    const timeline = timelineOf({ ...methodInput(), manifests: [labelled] }, "fixture")
    expect(timeline.cards[0]?.label).toBe("Crane dump of example.org")
  })
})

describe("cardViewsAt", () => {
  it("shows a card queued before its start, running from its start, and final once finished", () => {
    const timeline = timelineOf(methodInput(), "fixture")
    const statusOf = (elapsed: number, id: string) =>
      cardViewsAt(timeline, elapsed).find((view) => view.card.id.endsWith(id))?.status
    expect(statusOf(0, "search-directory")).toBe("running")
    expect(statusOf(450, "fetch-second-page")).toBe("running")
    expect(statusOf(400, "fetch-second-page")).toBe("queued")
    expect(statusOf(1800, "fetch-second-page")).toBe("failure")
    expect(statusOf(4050, "fetch-fixture-source")).toBe("retried")
  })

  it("pulses a card as retrying between its attempts, with the attempt counter", () => {
    const timeline = timelineOf(methodInput(), "fixture")
    const view = (elapsed: number) =>
      cardViewsAt(timeline, elapsed).find((item) => item.card.id.endsWith("fetch-fixture-source"))
    expect(view(1949)).toMatchObject({ status: "running", attempt: 1 })
    expect(view(2000)).toMatchObject({ status: "retrying", attempt: 2 })
    expect(view(3000)).toMatchObject({ status: "retrying", attempt: 3 })
    expect(view(4050)).toMatchObject({ status: "retried", attempt: 3, progress: 1 })
  })
})

describe("tallyAt", () => {
  it("counts nothing from a failed fetch, and counts the ledger once a fetch succeeds", () => {
    const input = methodInput()
    const timeline = timelineOf(input, "fixture")
    expect(tallyAt(input, timeline, 1800)).toEqual({ sources: 0, evidence: 0, claims: 0, records: 0 })
    expect(tallyAt(input, timeline, 4049)).toEqual({ sources: 0, evidence: 0, claims: 0, records: 0 })
    expect(tallyAt(input, timeline, 4050)).toEqual({ sources: 1, evidence: 1, claims: 1, records: 4 })
  })

  it("reaches the ledger totals at the end of the run and never falls back", () => {
    const input = methodInput()
    const timeline = timelineOf(input, "fixture")
    const end = tallyAt(input, timeline, timeline.durationMs)
    expect(end).toEqual({ sources: 1, evidence: 1, claims: 1, records: 4 })
    expect(tallyAt(input, timeline, 0)).toEqual({ sources: 0, evidence: 0, claims: 0, records: 0 })
  })
})

describe("stepTarget", () => {
  it("moves to the next event time, and to the previous one, and stops at the ends", () => {
    const timeline = timelineOf(methodInput(), "fixture")
    expect(stepTarget(timeline, 0, "next")).toBe(450)
    expect(stepTarget(timeline, 450, "previous")).toBe(0)
    expect(stepTarget(timeline, timeline.durationMs, "next")).toBe(timeline.durationMs)
    expect(stepTarget(timeline, 0, "previous")).toBe(0)
  })
})

describe("hostOf", () => {
  it("keeps the host only, never the path or the query", () => {
    expect(hostOf("https://www.example.org/listing/page-2?token=abc")).toBe("example.org")
    expect(hostOf("https://example.com/fleet-directory")).toBe("example.com")
  })
})

describe("replayInputOf", () => {
  it("keeps the sources as hosts, so no full locator reaches the view", () => {
    const input = replayInputOf(decodeFindings([fixtureTopic()]))
    expect(input.sources).toEqual([{ source_id: "fixture-source-1", host: "example.com" }])
    expect(Object.keys(input.sources[0] ?? {}).sort()).toEqual(["host", "source_id"])
  })
})

// Per-step reconstruction. A step is reconstructed when its own note says its times were rebuilt, or when the run's
// note says the whole run was and the step has no note of its own. A measured step keeps its real times.
describe("per-step reconstruction", () => {
    it("flags each step of a mixed run by its own note, so its measured steps stay measured", () => {
    const timeline = timelineOf(mixedInput(), "fixture-mixed")
    expect(timeline.cards.map((card) => card.reconstructed)).toEqual([true, false, false])
  })

  it("draws the measured steps of a mixed run at their real times, on one scale", () => {
    const timeline = timelineOf(mixedInput(), "fixture-mixed")
    const [, fetch, derive] = timeline.cards
    // Measured from the first measured start (10:00:10): 5 s of real time fits TARGET_MS, so the scale is 1.8.
    expect(fetch).toMatchObject({ startMs: 0, endMs: 7200 })
    expect(derive).toMatchObject({ startMs: 7200, endMs: 9000 })
  })

  // The rich run has notes on two steps that say nothing about timing. Those steps keep their own word: the run's
  // note reaches only the steps with no note of their own.
  it("reconstructs each step with no note of its own when the run's note says the whole run was", () => {
    const run = { ...richRun(), note: "Timings reconstructed after the run" }
    const timeline = timelineOf({ ...methodInput(), manifests: [run] }, "fixture")
    expect(timeline.reconstructedSteps).toBe(3)
    expect(timeline.cards.find((card) => card.id.endsWith("fetch-fixture-source"))?.reconstructed).toBe(false)
  })

  it("keeps a step measured when its own note says nothing about timing, even under a whole-run note", () => {
    const [first, ...rest] = richRun().steps
    const run = { ...richRun(), note: "Timings reconstructed after the run", steps: [{ ...first!, note: "Crane dump ok" }, ...rest] }
    const timeline = timelineOf({ ...methodInput(), manifests: [run] }, "fixture")
    expect(timeline.cards.find((card) => card.id.endsWith("search-directory"))?.reconstructed).toBe(false)
  })
})

// A claim or a record with no source or no claim is not yet in: an empty list is not a ledger entry.
describe("tallyAt with empty lists", () => {
  it("never counts an empty claim or an empty record as in", () => {
    const input = methodInput()
    const timeline = timelineOf(input, "fixture")
    const padded = {
      ...input,
      claims: [...input.claims, { claim_id: "claim-empty", cited_source_ids: [] }],
      records: [...input.records, []]
    }
    expect(tallyAt(padded, timeline, timeline.durationMs)).toEqual({ sources: 1, evidence: 1, claims: 1, records: 4 })
  })
})
