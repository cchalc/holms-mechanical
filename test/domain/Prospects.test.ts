import { describe, expect, it } from "vitest"
import { decodeFindings } from "#domain/Findings"
import { boardOf, isFiltered, matches, unavailableTypes, visibleRows, type ProspectBoard, type ProspectInputs } from "#domain/Prospects"
import { prospectsTopic } from "./prospects-fixture.ts"

// The board is built from the decoded fixture, with the scores the tests choose. Scores are parts that add
// up to the total: fit + signal + proximity = total.
const scores: NonNullable<ProspectInputs["scores"]> = {
  "bravo-construction": { total: 71, fit: 40, signal: 15, proximity: 16 },
  "alpha-hauling": { total: 62, fit: 30, signal: 20, proximity: 12 },
  "delta-works-yard": { total: 48, fit: 25, signal: 10, proximity: 13 },
  "charlie-courier": { total: 35, fit: 20, signal: 5, proximity: 10 }
}
const unscored = (): ProspectBoard => boardOf(decodeFindings([prospectsTopic()]))
const scored = (): ProspectBoard => boardOf(decodeFindings([prospectsTopic()]), { scores })
const ids = (board: ProspectBoard, search: Parameters<typeof visibleRows>[1]) =>
  visibleRows(board, search).map((row) => row.prospect.prospect_id)
const ANY = { sort: "score" as const }

describe("boardOf", () => {
  it("leaves out the likely existing account and counts it", () => {
    const board = unscored()
    expect(board.rows.map((row) => row.prospect.prospect_id)).not.toContain("echo-existing")
    expect(board.excluded).toBe(1)
  })

  it("reports no scores until they are written, and marks the board scored once they are", () => {
    expect(unscored().rows.every((row) => row.score === undefined)).toBe(true)
    expect(unscored().scored).toBe(false)
    expect(scored().scored).toBe(true)
    expect(scored().rows.find((row) => row.prospect.prospect_id === "bravo-construction")?.score?.total).toBe(71)
  })

  it("picks the strongest signal inside its window as the top signal", () => {
    const bravo = unscored().rows.find((row) => row.prospect.prospect_id === "bravo-construction")
    // The complaint is from 2025, outside its 12 months, so the hiring signal is the top one.
    expect(bravo?.topSignal?.signal.signal_id).toBe("sig-bravo-hiring")
    expect(bravo?.timeline.map((entry) => entry.signal.signal_id)).toEqual(["sig-bravo-hiring", "sig-bravo-complaint"])
    expect(bravo?.timeline.find((entry) => entry.signal.signal_id === "sig-bravo-complaint")?.inWindow).toBe(false)
  })

  it("gives the prospect's sources from its claims, each once", () => {
    const bravo = unscored().rows.find((row) => row.prospect.prospect_id === "bravo-construction")
    expect(bravo?.sources.map((source) => source.source_id)).toEqual(["ps-directory", "ps-news"])
  })

  it("names the provider and the fleet competitor ties", () => {
    const alpha = unscored().rows.find((row) => row.prospect.prospect_id === "alpha-hauling")
    expect(alpha?.provider).toBe("Example Fleet Services Ltd.")
    expect(alpha?.links).toEqual([
      { kind: "probable_customer", competitor: "Example Fleet Services Ltd.", basis: "A public review names it as a customer" }
    ])
  })
})

describe("visibleRows", () => {
  it("ranks by fleet size, then distance, while no score exists", () => {
    expect(ids(unscored(), ANY)).toEqual(["delta-works-yard", "bravo-construction", "alpha-hauling", "charlie-courier"])
  })

  it("ranks by score, with the unscored rows last, once scores exist", () => {
    expect(ids(scored(), ANY)).toEqual(["bravo-construction", "alpha-hauling", "delta-works-yard", "charlie-courier"])
  })

  it("sorts by distance and by fleet size", () => {
    expect(ids(unscored(), { sort: "distance" })).toEqual(["alpha-hauling", "bravo-construction", "delta-works-yard", "charlie-courier"])
    expect(ids(unscored(), { sort: "fleet" })).toEqual(["delta-works-yard", "bravo-construction", "alpha-hauling", "charlie-courier"])
  })

  it("filters by area, sector and the least fleet size", () => {
    expect(ids(unscored(), { ...ANY, area: "Tilbury" })).toEqual(["alpha-hauling"])
    expect(ids(unscored(), { ...ANY, sector: "Construction" })).toEqual(["bravo-construction"])
    expect(ids(unscored(), { ...ANY, fleet: 10 })).toEqual(["delta-works-yard", "bravo-construction"])
  })

  it("filters by a signal type that is inside its window", () => {
    expect(ids(unscored(), { ...ANY, signal: "hiring" })).toEqual(["bravo-construction", "alpha-hauling"])
    // The complaint is outside its window, so no prospect matches it.
    expect(ids(unscored(), { ...ANY, signal: "complaint" })).toEqual([])
  })

  it("filters by minimum score, and a prospect with no score never meets one", () => {
    expect(ids(scored(), { ...ANY, minScore: 50 })).toEqual(["bravo-construction", "alpha-hauling"])
    expect(ids(unscored(), { ...ANY, minScore: 1 })).toEqual([])
  })

  it("treats an empty sector or signal as any", () => {
    expect(isFiltered({ sort: "score", sector: "" })).toBe(false)
    expect(matches({ sort: "score", signal: "" })(unscored().rows[0]!)).toBe(true)
  })
})

describe("the prospects the ranking leaves out", () => {
  it("lists a likely existing account as unranked, so its page can say why it has no row", () => {
    expect(unscored().unranked.map((prospect) => prospect.prospect_id)).toEqual(["echo-existing"])
  })
})

describe("switch signal types the catalogue marks not_available", () => {
  it("reads the not_available types from the raw catalogue", () => {
    expect([...unavailableTypes([JSON.stringify([
      { type: "hiring", availability: "detected" },
      { type: "in_house_mechanic_role", availability: "not_available" },
      { type: "complaint" }
    ])])]).toEqual(["in_house_mechanic_role"])
  })

  it("counts no signal of such a type on the timeline or as the top signal", () => {
    // The decoder refuses an availability field, so the raw catalogue says it here, as the page's raw read does.
    const raw = JSON.stringify([{ type: "in_house_mechanic_role", availability: "not_available" }])
    const board = boardOf(decodeFindings([prospectsTopic()]), { unavailable: unavailableTypes([raw]) })
    const alpha = board.rows.find((row) => row.prospect.prospect_id === "alpha-hauling")
    expect(alpha?.timeline.map((entry) => entry.signal.type)).not.toContain("in_house_mechanic_role")
    expect(alpha?.topSignal?.signal.type).not.toBe("in_house_mechanic_role")
  })
})
